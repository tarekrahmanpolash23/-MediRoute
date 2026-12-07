import math
import os
import secrets

from django.shortcuts import get_object_or_404
from django.contrib.auth.models import User
from django.db import transaction, models
from django.utils import timezone

from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response

from .models import (
    Hospital,
    Referral,
    Notification,
    UserProfile,
    HospitalResource,
    HospitalResourceRequest,
    AmbulanceLocation,
    AmbulanceAssignment,
    AmbulanceRequest,
)

from .serializers import (
    RegisterSerializer,
    HospitalSerializer,
    ReferralSerializer,
    NotificationSerializer,
    HospitalResourceSerializer,
    HospitalResourceRequestSerializer,
    AmbulanceAssignmentSerializer,
)


# =====================================================
# CONSTANTS
# =====================================================

ACTIVE_AMBULANCE_STATUSES = [
    'Assigned',
    'Accepted',
    'Picked Up',
    'In Transit',
]

AMBULANCE_STATUS_TRANSITIONS = {
    'Assigned': 'Accepted',
    'Accepted': 'Picked Up',
    'Picked Up': 'In Transit',
    'In Transit': 'Completed',
}


# =====================================================
# ROLE HELPERS
# =====================================================

def get_user_role(user):
    try:
        return user.profile.role
    except Exception:
        return None


def has_role(user, roles):
    return get_user_role(user) in roles


def get_full_name(user):
    name = f'{user.first_name} {user.last_name}'.strip()
    return name or user.username


# =====================================================
# AMBULANCE HELPERS
# =====================================================

def has_active_ambulance_assignment(user):
    return AmbulanceAssignment.objects.filter(
        ambulance_crew=user,
        status__in=ACTIVE_AMBULANCE_STATUSES
    ).exists()


def get_ambulance_availability(user):
    try:
        profile = user.profile
    except UserProfile.DoesNotExist:
        return False

    if profile.role != 'Ambulance Crew':
        return False

    if not profile.is_approved:
        return False

    if has_active_ambulance_assignment(user):
        return False

    return profile.is_available


def get_available_crews(hospital_id):
    """
    Return only approved, active, available crews
    belonging to the referring hospital.
    """

    crews = User.objects.filter(
        is_active=True,
        profile__role='Ambulance Crew',
        profile__hospital_id=hospital_id,
        profile__is_approved=True,
        profile__is_available=True,
    ).select_related('profile')

    busy_crew_ids = AmbulanceAssignment.objects.filter(
        status__in=ACTIVE_AMBULANCE_STATUSES
    ).values_list('ambulance_crew_id', flat=True)

    return crews.exclude(id__in=busy_crew_ids)


def serialize_ambulance_request(ambulance_request):
    crew = ambulance_request.ambulance_crew
    referral = ambulance_request.referral

    return {
        'id': ambulance_request.id,
        'referral': referral.id,
        'patient_name': referral.patient_name,
        'patient_age': referral.age,
        'patient_gender': referral.gender,
        'patient_phone': referral.phone,
        'diagnosis': referral.diagnosis,
        'specialty': referral.specialty,
        'priority': referral.priority,
        'requires_icu': referral.requires_icu,

        'referring_hospital': referral.referring_hospital_id,
        'referring_hospital_name': (
            referral.referring_hospital.name
            if referral.referring_hospital else None
        ),

        'receiving_hospital': referral.receiving_hospital_id,
        'receiving_hospital_name': (
            referral.receiving_hospital.name
            if referral.receiving_hospital else None
        ),

        'receiving_hospital_latitude': (
            referral.receiving_hospital.latitude
            if referral.receiving_hospital else None
        ),

        'receiving_hospital_longitude': (
            referral.receiving_hospital.longitude
            if referral.receiving_hospital else None
        ),

        'ambulance_crew': crew.id,
        'ambulance_crew_name': get_full_name(crew),
        'ambulance_vehicle_number': crew.profile.ambulance_vehicle_number,

        'status': ambulance_request.status,
        'assignment': ambulance_request.assignment_id,
        'requested_by': ambulance_request.requested_by_id,
        'created_at': ambulance_request.created_at,
        'responded_at': ambulance_request.responded_at,
    }


# =====================================================
# NOTIFICATION HELPERS
# =====================================================

def create_notification(
    recipient,
    title,
    message,
    notification_type='System',
    referral=None
):
    if recipient and recipient.is_active:
        Notification.objects.create(
            recipient=recipient,
            referral=referral,
            title=title,
            message=message,
            notification_type=notification_type
        )


def notify_role(
    role,
    title,
    message,
    notification_type='System',
    referral=None
):
    users = User.objects.filter(
        is_active=True,
        profile__role=role
    )

    for user in users:
        create_notification(
            recipient=user,
            title=title,
            message=message,
            notification_type=notification_type,
            referral=referral
        )


def notify_hospital_staff(
    hospital_id,
    title,
    message,
    notification_type='System',
    referral=None
):
    if not hospital_id:
        return

    users = User.objects.filter(
        is_active=True,
        profile__role='Hospital Staff',
        profile__hospital_id=hospital_id
    )

    for user in users:
        create_notification(
            recipient=user,
            title=title,
            message=message,
            notification_type=notification_type,
            referral=referral
        )


def notify_patient(
    referral,
    title,
    message,
    notification_type='Referral'
):
    patient_users = User.objects.filter(
        is_active=True,
        profile__role='Patient / Attendant',
        profile__phone=referral.phone
    )

    for user in patient_users:
        create_notification(
            recipient=user,
            title=title,
            message=message,
            notification_type=notification_type,
            referral=referral
        )


# =====================================================
# DISPATCH AMBULANCE REQUESTS
# =====================================================

def dispatch_ambulance_requests(referral, requested_by):
    """
    Send ambulance requests to every eligible crew
    belonging to the referring hospital.
    """

    if referral.status != 'Accepted':
        return {
            'success': False,
            'message': 'Only accepted referrals can receive ambulance requests.',
            'created_count': 0,
        }

    if not referral.referring_hospital_id:
        return {
            'success': False,
            'message': 'Referring hospital is missing.',
            'created_count': 0,
        }

    if not referral.receiving_hospital_id:
        return {
            'success': False,
            'message': 'Receiving hospital is missing.',
            'created_count': 0,
        }

    existing_assignment = AmbulanceAssignment.objects.filter(
        referral=referral,
        status__in=ACTIVE_AMBULANCE_STATUSES
    ).exists()

    if existing_assignment:
        return {
            'success': False,
            'message': 'This referral already has an active ambulance assignment.',
            'created_count': 0,
        }

    crews = get_available_crews(referral.referring_hospital_id)

    created_count = 0

    for crew in crews:

        ambulance_request, created = AmbulanceRequest.objects.get_or_create(
            referral=referral,
            ambulance_crew=crew,
            status='Pending',
            defaults={
                'requested_by': requested_by,
            }
        )

        if created:
            created_count += 1

            create_notification(
                crew,
                'New Ambulance Transfer Request',
                (
                    f'Transfer request for {referral.patient_name}. '
                    f'From: {referral.referring_hospital.name}. '
                    f'To: {referral.receiving_hospital.name}.'
                ),
                'Ambulance',
                referral
            )

    if created_count == 0:
        return {
            'success': False,
            'message': (
                'No new eligible ambulance crew found. '
                'All available crews may already have a request, '
                'or no approved crew is currently available.'
            ),
            'created_count': 0,
        }

    notify_hospital_staff(
        referral.referring_hospital_id,
        'Ambulance Requests Dispatched',
        (
            f'{created_count} ambulance crew request(s) '
            f'were sent for {referral.patient_name}.'
        ),
        'Ambulance',
        referral
    )

    return {
        'success': True,
        'message': 'Ambulance requests dispatched successfully.',
        'created_count': created_count,
    }


# =====================================================
# HEALTH CHECK
# =====================================================

@api_view(['GET'])
@permission_classes([AllowAny])
def health_check(request):
    return Response({
        'success': True,
        'project': 'MediRoute',
        'status': 'healthy'
    })


# =====================================================
# USER REGISTRATION
# =====================================================

@api_view(['POST'])
@permission_classes([AllowAny])
def register_user(request):

    serializer = RegisterSerializer(data=request.data)

    if serializer.is_valid():

        user = serializer.save()

        return Response({
            'success': True,
            'message': 'Account created successfully!',
            'user': {
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'role': user.profile.role,
                'phone': user.profile.phone,
                'first_name': user.first_name,
                'last_name': user.last_name,
                'full_name': get_full_name(user),
                'ambulance_vehicle_number': (
                    user.profile.ambulance_vehicle_number
                ),
                'hospital': user.profile.hospital_id,
                'is_approved': user.profile.is_approved,
            }
        }, status=status.HTTP_201_CREATED)

    return Response({
        'success': False,
        'errors': serializer.errors
    }, status=status.HTTP_400_BAD_REQUEST)


# =====================================================
# USER PROFILE
# =====================================================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def user_profile(request):

    user = request.user
    profile = user.profile

    return Response({
        'success': True,
        'user': {
            'id': user.id,
            'username': user.username,
            'email': user.email,
            'first_name': user.first_name,
            'last_name': user.last_name,
            'full_name': get_full_name(user),
            'role': profile.role,
            'phone': profile.phone,
            'ambulance_vehicle_number': profile.ambulance_vehicle_number,

            'is_available': (
                get_ambulance_availability(user)
                if profile.role == 'Ambulance Crew'
                else None
            ),

            'is_approved': profile.is_approved,

            'hospital': (
                profile.hospital.name
                if profile.hospital else None
            ),

            'hospital_id': profile.hospital_id,
        }
    })


# =====================================================
# HOSPITAL LIST AND CREATE
# =====================================================

@api_view(['GET', 'POST'])
@permission_classes([AllowAny])
def hospital_list_create(request):

    if request.method == 'GET':

        hospitals = Hospital.objects.filter(
            is_active=True
        ).order_by('name')

        serializer = HospitalSerializer(hospitals, many=True)

        return Response({
            'success': True,
            'count': hospitals.count(),
            'hospitals': serializer.data
        })

    if not has_role(request.user, ['Doctor', 'DGHS Admin']):
        return Response({
            'success': False,
            'message': 'You do not have permission to create hospitals.'
        }, status=status.HTTP_403_FORBIDDEN)

    serializer = HospitalSerializer(data=request.data)

    if serializer.is_valid():

        hospital = serializer.save()

        return Response({
            'success': True,
            'message': 'Hospital created successfully!',
            'hospital': HospitalSerializer(hospital).data
        }, status=status.HTTP_201_CREATED)

    return Response({
        'success': False,
        'errors': serializer.errors
    }, status=status.HTTP_400_BAD_REQUEST)


# =====================================================
# HOSPITAL DETAIL / UPDATE / DELETE
# =====================================================

@api_view(['GET', 'PUT', 'PATCH', 'DELETE'])
@permission_classes([IsAuthenticated])
def hospital_detail(request, pk):

    hospital = get_object_or_404(Hospital, pk=pk)

    if request.method == 'GET':
        return Response({
            'success': True,
            'hospital': HospitalSerializer(hospital).data
        })

    if not has_role(request.user, ['Doctor', 'DGHS Admin']):
        return Response({
            'success': False,
            'message': 'You do not have permission to modify hospitals.'
        }, status=status.HTTP_403_FORBIDDEN)

    if request.method == 'DELETE':

        hospital.delete()

        return Response({
            'success': True,
            'message': 'Hospital deleted successfully!'
        })

    serializer = HospitalSerializer(
        hospital,
        data=request.data,
        partial=request.method == 'PATCH'
    )

    if serializer.is_valid():

        hospital = serializer.save()

        return Response({
            'success': True,
            'message': 'Hospital updated successfully!',
            'hospital': HospitalSerializer(hospital).data
        })

    return Response({
        'success': False,
        'errors': serializer.errors
    }, status=status.HTTP_400_BAD_REQUEST)


# =====================================================
# REFERRAL LIST AND CREATE
# =====================================================

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def referral_list_create(request):

    user = request.user
    role = get_user_role(user)

    if request.method == 'POST':

        if role != 'Doctor':
            return Response({
                'success': False,
                'message': 'Only Doctors can create referrals.'
            }, status=status.HTTP_403_FORBIDDEN)

        referring_hospital = user.profile.hospital

        if not referring_hospital:
            return Response({
                'success': False,
                'message': (
                    'Your Doctor account is not assigned to a hospital. '
                    'Please contact the administrator.'
                )
            }, status=status.HTTP_400_BAD_REQUEST)

        serializer = ReferralSerializer(data=request.data)

        if serializer.is_valid():

            referral = serializer.save(
                created_by=user,
                referring_hospital=referring_hospital
            )

            notify_hospital_staff(
                referral.receiving_hospital_id,
                'New Patient Referral',
                f'New referral received for {referral.patient_name}.',
                'Referral',
                referral
            )

            notify_role(
                'DGHS Admin',
                'New Referral Created',
                f'A new referral has been created for {referral.patient_name}.',
                'Referral',
                referral
            )

            return Response({
                'success': True,
                'message': 'Patient referral created successfully!',
                'referral': ReferralSerializer(referral).data
            }, status=status.HTTP_201_CREATED)

        return Response({
            'success': False,
            'errors': serializer.errors
        }, status=status.HTTP_400_BAD_REQUEST)

    referrals = Referral.objects.select_related(
        'created_by',
        'referring_hospital',
        'receiving_hospital'
    ).order_by('-created_at')

    if role == 'Doctor':

        referrals = referrals.filter(created_by=user)

    elif role == 'Hospital Staff':

        hospital_id = user.profile.hospital_id

        if not hospital_id:
            return Response({
                'success': False,
                'message': 'Your account is not assigned to a hospital.'
            }, status=status.HTTP_403_FORBIDDEN)

        referrals = referrals.filter(
            models.Q(referring_hospital_id=hospital_id)
            | models.Q(receiving_hospital_id=hospital_id)
        )

    elif role == 'Ambulance Crew':

        assigned_referral_ids = AmbulanceAssignment.objects.filter(
            ambulance_crew=user,
            status__in=ACTIVE_AMBULANCE_STATUSES
        ).values_list('referral_id', flat=True)

        referrals = referrals.filter(id__in=assigned_referral_ids)

    elif role == 'Patient / Attendant':

        referrals = referrals.filter(phone=user.profile.phone)

    elif role != 'DGHS Admin':

        return Response({
            'success': False,
            'message': 'Invalid user role.'
        }, status=status.HTTP_403_FORBIDDEN)

    serializer = ReferralSerializer(referrals, many=True)

    return Response({
        'success': True,
        'count': referrals.count(),
        'referrals': serializer.data
    })


# =====================================================
# REFERRAL DETAIL / UPDATE / ACCEPT / DECLINE
# =====================================================

@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def referral_detail(request, pk):

    referral = get_object_or_404(
        Referral.objects.select_related(
            'created_by',
            'referring_hospital',
            'receiving_hospital'
        ),
        pk=pk
    )

    user = request.user
    role = get_user_role(user)

    allowed = False

    if role == 'DGHS Admin':
        allowed = True

    elif referral.created_by_id == user.id:
        allowed = True

    elif role == 'Hospital Staff':

        hospital_id = user.profile.hospital_id

        allowed = (
            hospital_id is not None
            and (
                referral.referring_hospital_id == hospital_id
                or referral.receiving_hospital_id == hospital_id
            )
        )

    elif role == 'Patient / Attendant':

        allowed = referral.phone == user.profile.phone

    elif role == 'Ambulance Crew':

        allowed = AmbulanceAssignment.objects.filter(
            referral=referral,
            ambulance_crew=user,
            status__in=ACTIVE_AMBULANCE_STATUSES + ['Completed']
        ).exists()

    if not allowed:
        return Response({
            'success': False,
            'message': 'You do not have permission to access this referral.'
        }, status=status.HTTP_403_FORBIDDEN)

    if request.method == 'GET':
        return Response({
            'success': True,
            'referral': ReferralSerializer(referral).data
        })

    # -----------------------------------------------
    # HOSPITAL STAFF ACCEPT / DECLINE
    # -----------------------------------------------

    if role == 'Hospital Staff':

        if referral.receiving_hospital_id != user.profile.hospital_id:
            return Response({
                'success': False,
                'message': 'Only the receiving hospital can review this referral.'
            }, status=status.HTTP_403_FORBIDDEN)

        if referral.status != 'Pending':
            return Response({
                'success': False,
                'message': 'Only pending referrals can be accepted or declined.'
            }, status=status.HTTP_400_BAD_REQUEST)

        new_status = request.data.get('status')

        if new_status not in ['Accepted', 'Declined']:
            return Response({
                'success': False,
                'message': 'Hospital Staff can only accept or decline referrals.'
            }, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():

            locked_referral = Referral.objects.select_for_update().get(
                pk=referral.pk
            )

            if locked_referral.status != 'Pending':
                return Response({
                    'success': False,
                    'message': 'This referral has already been reviewed.'
                }, status=status.HTTP_409_CONFLICT)

            locked_referral.status = new_status
            locked_referral.save(update_fields=['status', 'updated_at'])

        referral = locked_referral

        create_notification(
            referral.created_by,
            f'Referral {new_status}',
            (
                f'{referral.patient_name} referral has been '
                f'{new_status.lower()} by the hospital.'
            ),
            'Referral',
            referral
        )

        notify_patient(
            referral,
            f'Referral {new_status}',
            f'Your referral has been {new_status.lower()}.'
        )

        dispatch_result = None

        if new_status == 'Accepted':

            dispatch_result = dispatch_ambulance_requests(
                referral,
                user
            )

        return Response({
            'success': True,
            'message': f'Referral {new_status.lower()} successfully!',
            'referral': ReferralSerializer(referral).data,
            'ambulance_dispatch': dispatch_result
        })

    # -----------------------------------------------
    # AMBULANCE CREW
    # -----------------------------------------------

    if role == 'Ambulance Crew':

        return Response({
            'success': False,
            'message': (
                'Please update your transfer status through '
                'the Ambulance Assignment API.'
            )
        }, status=status.HTTP_400_BAD_REQUEST)

    # -----------------------------------------------
    # DOCTOR UPDATE
    # -----------------------------------------------

    if role == 'Doctor':

        if referral.created_by_id != user.id:
            return Response({
                'success': False,
                'message': 'You can only update your own referrals.'
            }, status=status.HTTP_403_FORBIDDEN)

        if referral.status != 'Pending':
            return Response({
                'success': False,
                'message': 'Only pending referrals can be edited.'
            }, status=status.HTTP_400_BAD_REQUEST)

        serializer = ReferralSerializer(
            referral,
            data=request.data,
            partial=True
        )

        if serializer.is_valid():

            serializer.save()

            return Response({
                'success': True,
                'message': 'Referral updated successfully!',
                'referral': serializer.data
            })

        return Response({
            'success': False,
            'errors': serializer.errors
        }, status=status.HTTP_400_BAD_REQUEST)

    # -----------------------------------------------
    # DGHS ADMIN UPDATE
    # -----------------------------------------------

    if role == 'DGHS Admin':

        serializer = ReferralSerializer(
            referral,
            data=request.data,
            partial=True
        )

        if serializer.is_valid():

            serializer.save()
            referral.refresh_from_db()

            return Response({
                'success': True,
                'message': 'Referral updated successfully!',
                'referral': ReferralSerializer(referral).data
            })

        return Response({
            'success': False,
            'errors': serializer.errors
        }, status=status.HTTP_400_BAD_REQUEST)

    return Response({
        'success': False,
        'message': 'You do not have permission to update this referral.'
    }, status=status.HTTP_403_FORBIDDEN)


# =====================================================
# PATIENT TRACKING
# =====================================================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def patient_track_referral(request, phone):

    role = get_user_role(request.user)

    if role not in ['Patient / Attendant', 'DGHS Admin']:
        return Response({
            'success': False,
            'message': 'You do not have permission to track referrals.'
        }, status=status.HTTP_403_FORBIDDEN)

    phone = str(phone).strip()

    if not phone:
        return Response({
            'success': False,
            'message': 'Phone number is required.'
        }, status=status.HTTP_400_BAD_REQUEST)

    if role == 'Patient / Attendant':

        if phone != request.user.profile.phone:
            return Response({
                'success': False,
                'message': (
                    'You can only track referrals linked '
                    'to your registered phone number.'
                )
            }, status=status.HTTP_403_FORBIDDEN)

    referrals = Referral.objects.filter(
        phone=phone
    ).select_related(
        'created_by',
        'referring_hospital',
        'receiving_hospital'
    ).order_by('-created_at')

    serializer = ReferralSerializer(referrals, many=True)

    return Response({
        'success': True,
        'count': referrals.count(),
        'referrals': serializer.data
    })


# =====================================================
# INTELLIGENT HOSPITAL MATCHING
# =====================================================

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def hospital_matching(request):

    role = get_user_role(request.user)

    if role not in ['Doctor', 'DGHS Admin']:
        return Response({
            'success': False,
            'message': 'You do not have permission to use hospital matching.'
        }, status=status.HTTP_403_FORBIDDEN)

    specialty = str(request.data.get('specialty', '')).strip()

    if not specialty:
        return Response({
            'success': False,
            'message': 'Patient specialty is required.'
        }, status=status.HTTP_400_BAD_REQUEST)

    def parse_bool(value):

        if isinstance(value, bool):
            return value

        if isinstance(value, str):

            value = value.strip().lower()

            if value in ['true', '1', 'yes']:
                return True

            if value in ['false', '0', 'no', '']:
                return False

            raise ValueError()

        if value in [0, 1, None]:
            return bool(value)

        raise ValueError()

    try:

        requires_icu = parse_bool(
            request.data.get('requires_icu', False)
        )

        requires_blood_bank = parse_bool(
            request.data.get('requires_blood_bank', False)
        )

        requires_emergency = parse_bool(
            request.data.get('requires_emergency', False)
        )

        patient_lat = request.data.get('latitude')
        patient_lon = request.data.get('longitude')

        patient_lat = (
            float(patient_lat)
            if patient_lat not in [None, '']
            else None
        )

        patient_lon = (
            float(patient_lon)
            if patient_lon not in [None, '']
            else None
        )

        if (patient_lat is None) != (patient_lon is None):
            raise ValueError()

        if patient_lat is not None and not -90 <= patient_lat <= 90:
            raise ValueError()

        if patient_lon is not None and not -180 <= patient_lon <= 180:
            raise ValueError()

    except (ValueError, TypeError):

        return Response({
            'success': False,
            'message': 'Invalid location or requirement values.'
        }, status=status.HTTP_400_BAD_REQUEST)

    hospitals = Hospital.objects.filter(
        is_active=True
    ).order_by('name')

    recommendations = []
    excluded_hospitals = []

    for hospital in hospitals:

        reasons = []
        facility_score = 0

        hospital_specialties = [
            str(item).strip().lower()
            for item in (hospital.specialties or [])
        ]

        if specialty.lower() not in hospital_specialties:

            excluded_hospitals.append({
                'hospital_id': hospital.id,
                'hospital_name': hospital.name,
                'reason': 'Required specialty is unavailable.'
            })

            continue

        facility_score += 35
        reasons.append('Required specialty is available.')

        if hospital.available_beds <= 0:

            excluded_hospitals.append({
                'hospital_id': hospital.id,
                'hospital_name': hospital.name,
                'reason': 'No available beds.'
            })

            continue

        facility_score += 20
        reasons.append(
            f'{hospital.available_beds} beds are available.'
        )

        if requires_icu:

            if hospital.available_icu_beds <= 0:

                excluded_hospitals.append({
                    'hospital_id': hospital.id,
                    'hospital_name': hospital.name,
                    'reason': 'Required ICU bed is unavailable.'
                })

                continue

            facility_score += 25

            reasons.append(
                f'{hospital.available_icu_beds} ICU beds are available.'
            )

        elif hospital.available_icu_beds > 0:

            facility_score += 15
            reasons.append('ICU facility is available.')

        if requires_emergency and not hospital.has_emergency:

            excluded_hospitals.append({
                'hospital_id': hospital.id,
                'hospital_name': hospital.name,
                'reason': 'Emergency facility is unavailable.'
            })

            continue

        if hospital.has_emergency:

            facility_score += 10
            reasons.append('Emergency facility is available.')

        if requires_blood_bank and not hospital.has_blood_bank:

            excluded_hospitals.append({
                'hospital_id': hospital.id,
                'hospital_name': hospital.name,
                'reason': 'Blood bank facility is unavailable.'
            })

            continue

        if hospital.has_blood_bank:

            facility_score += 5
            reasons.append('Blood bank facility is available.')

        max_facility_score = (
            35
            + 20
            + (25 if requires_icu else 15)
            + 10
            + 5
        )

        facility_percentage = (
            facility_score / max_facility_score
        ) * 100

        distance = None
        distance_score = None

        if (
            patient_lat is not None
            and patient_lon is not None
            and hospital.latitude is not None
            and hospital.longitude is not None
        ):

            lat1 = math.radians(patient_lat)
            lon1 = math.radians(patient_lon)

            lat2 = math.radians(float(hospital.latitude))
            lon2 = math.radians(float(hospital.longitude))

            dlat = lat2 - lat1
            dlon = lon2 - lon1

            a = (
                math.sin(dlat / 2) ** 2
                + math.cos(lat1)
                * math.cos(lat2)
                * math.sin(dlon / 2) ** 2
            )

            a = max(0, min(1, a))

            c = 2 * math.atan2(
                math.sqrt(a),
                math.sqrt(1 - a)
            )

            distance = round(6371 * c, 2)

            distance_score = max(
                0,
                100 - (distance * 2)
            )

            reasons.append(
                f'Hospital is approximately {distance} km away.'
            )

        if distance_score is not None:

            final_score = (
                facility_percentage * 0.75
                + distance_score * 0.25
            )

        else:

            final_score = facility_percentage

        recommendations.append({
            'hospital': HospitalSerializer(hospital).data,
            'match_score': round(final_score, 2),
            'facility_score': round(facility_percentage, 2),
            'distance_score': (
                round(distance_score, 2)
                if distance_score is not None
                else None
            ),
            'distance_km': distance,
            'reasons': reasons
        })

    recommendations.sort(
        key=lambda item: (
            -item['match_score'],
            item['distance_km']
            if item['distance_km'] is not None
            else float('inf')
        )
    )

    for index, item in enumerate(recommendations, start=1):
        item['rank'] = index

    return Response({
        'success': True,
        'message': 'Hospital matching completed successfully!',
        'ranking_method': (
            '75% facility suitability and 25% distance suitability '
            'when patient location is provided.'
        ),
        'location_provided': patient_lat is not None,
        'total_matched': len(recommendations),
        'recommendations': recommendations,
        'excluded_hospitals': excluded_hospitals
    })


# =====================================================
# NOTIFICATION LIST
# =====================================================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def notification_list(request):

    notifications = Notification.objects.filter(
        recipient=request.user
    ).select_related(
        'recipient',
        'referral'
    ).order_by('-created_at')

    serializer = NotificationSerializer(
        notifications,
        many=True
    )

    return Response({
        'success': True,
        'total': notifications.count(),
        'unread_count': notifications.filter(is_read=False).count(),
        'notifications': serializer.data
    })


# =====================================================
# MARK NOTIFICATION AS READ
# =====================================================

@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def notification_mark_read(request, pk):

    notification = get_object_or_404(
        Notification,
        pk=pk,
        recipient=request.user
    )

    notification.is_read = True
    notification.save(update_fields=['is_read'])

    return Response({
        'success': True,
        'message': 'Notification marked as read.',
        'notification': NotificationSerializer(notification).data
    })


# =====================================================
# HOSPITAL RESOURCE LIST AND CREATE
# =====================================================

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def resource_list_create(request):

    role = get_user_role(request.user)

    if request.method == 'GET':

        resources = HospitalResource.objects.select_related(
            'hospital',
            'updated_by'
        ).filter(
            hospital__is_active=True
        ).order_by('-updated_at')

        hospital_id = request.query_params.get('hospital')
        resource_type = request.query_params.get('resource_type')
        available = request.query_params.get('available')

        if hospital_id:
            resources = resources.filter(hospital_id=hospital_id)

        if resource_type:
            resources = resources.filter(
                resource_type__iexact=resource_type
            )

        if available is not None:
            resources = resources.filter(
                is_available=available.lower() in ['true', '1', 'yes']
            )

        serializer = HospitalResourceSerializer(resources, many=True)

        return Response({
            'success': True,
            'count': resources.count(),
            'resources': serializer.data
        })

    if role not in ['Hospital Staff', 'DGHS Admin']:

        return Response({
            'success': False,
            'message': 'Only Hospital Staff and DGHS Admin can create resources.'
        }, status=status.HTTP_403_FORBIDDEN)

    serializer = HospitalResourceSerializer(data=request.data)

    if serializer.is_valid():

        if role == 'Hospital Staff':

            hospital_id = request.user.profile.hospital_id

            if not hospital_id:
                return Response({
                    'success': False,
                    'message': 'Your account is not assigned to a hospital.'
                }, status=status.HTTP_403_FORBIDDEN)

            if serializer.validated_data['hospital'].id != hospital_id:
                return Response({
                    'success': False,
                    'message': 'You can only create resources for your assigned hospital.'
                }, status=status.HTTP_403_FORBIDDEN)

        resource = serializer.save(updated_by=request.user)

        notify_role(
            'DGHS Admin',
            'Hospital Resource Added',
            (
                f'{resource.resource_name} has been added '
                f'for {resource.hospital.name}.'
            ),
            'System'
        )

        return Response({
            'success': True,
            'message': 'Hospital resource created successfully!',
            'resource': HospitalResourceSerializer(resource).data
        }, status=status.HTTP_201_CREATED)

    return Response({
        'success': False,
        'errors': serializer.errors
    }, status=status.HTTP_400_BAD_REQUEST)


# =====================================================
# RESOURCE DETAIL / UPDATE / DELETE
# =====================================================

@api_view(['GET', 'PUT', 'PATCH', 'DELETE'])
@permission_classes([IsAuthenticated])
def resource_detail(request, pk):

    resource = get_object_or_404(
        HospitalResource.objects.select_related(
            'hospital',
            'updated_by'
        ),
        pk=pk
    )

    role = get_user_role(request.user)

    if request.method == 'GET':
        return Response({
            'success': True,
            'resource': HospitalResourceSerializer(resource).data
        })

    if role not in ['Hospital Staff', 'DGHS Admin']:
        return Response({
            'success': False,
            'message': 'You do not have permission to modify resources.'
        }, status=status.HTTP_403_FORBIDDEN)

    if role == 'Hospital Staff':

        if request.user.profile.hospital_id != resource.hospital_id:
            return Response({
                'success': False,
                'message': 'You can only modify resources belonging to your hospital.'
            }, status=status.HTTP_403_FORBIDDEN)

    if request.method == 'DELETE':

        resource.delete()

        return Response({
            'success': True,
            'message': 'Hospital resource deleted successfully!'
        })

    serializer = HospitalResourceSerializer(
        resource,
        data=request.data,
        partial=request.method == 'PATCH'
    )

    if serializer.is_valid():

        if role == 'Hospital Staff':

            new_hospital = serializer.validated_data.get(
                'hospital',
                resource.hospital
            )

            if new_hospital.id != request.user.profile.hospital_id:
                return Response({
                    'success': False,
                    'message': 'You cannot move resources to another hospital.'
                }, status=status.HTTP_403_FORBIDDEN)

        updated_resource = serializer.save(updated_by=request.user)

        notify_role(
            'DGHS Admin',
            'Hospital Resource Updated',
            (
                f'{updated_resource.resource_name} at '
                f'{updated_resource.hospital.name} has been updated.'
            ),
            'System'
        )

        return Response({
            'success': True,
            'message': 'Hospital resource updated successfully!',
            'resource': HospitalResourceSerializer(updated_resource).data
        })

    return Response({
        'success': False,
        'errors': serializer.errors
    }, status=status.HTTP_400_BAD_REQUEST)


# =====================================================
# HOSPITAL RESOURCE REQUEST LIST AND CREATE
# =====================================================

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def resource_request_list_create(request):

    user = request.user
    role = get_user_role(user)

    if role not in ['Hospital Staff', 'DGHS Admin']:
        return Response({
            'success': False,
            'message': 'Only Hospital Staff and DGHS Admin can manage resource requests.'
        }, status=status.HTTP_403_FORBIDDEN)

    if request.method == 'GET':

        requests = HospitalResourceRequest.objects.select_related(
            'requester_hospital',
            'receiving_hospital',
            'requested_by',
            'reviewed_by'
        ).order_by('-created_at')

        direction = request.query_params.get('direction')

        if role == 'Hospital Staff':

            hospital_id = user.profile.hospital_id

            if not hospital_id:
                return Response({
                    'success': False,
                    'message': 'Your account is not assigned to a hospital.'
                }, status=status.HTTP_403_FORBIDDEN)

            if direction == 'sent':

                requests = requests.filter(
                    requester_hospital_id=hospital_id
                )

            elif direction == 'received':

                requests = requests.filter(
                    receiving_hospital_id=hospital_id
                )

            else:

                requests = requests.filter(
                    models.Q(requester_hospital_id=hospital_id)
                    | models.Q(receiving_hospital_id=hospital_id)
                )

        else:

            if direction == 'sent':
                requests = requests.filter(requested_by=user)

            elif direction == 'received':

                hospital_id = request.query_params.get('hospital')

                if hospital_id:
                    requests = requests.filter(
                        receiving_hospital_id=hospital_id
                    )

        serializer = HospitalResourceRequestSerializer(
            requests,
            many=True
        )

        return Response({
            'success': True,
            'count': requests.count(),
            'requests': serializer.data
        })

    serializer = HospitalResourceRequestSerializer(data=request.data)

    if not serializer.is_valid():
        return Response({
            'success': False,
            'errors': serializer.errors
        }, status=status.HTTP_400_BAD_REQUEST)

    if role == 'Hospital Staff':

        hospital = user.profile.hospital

        if not hospital:
            return Response({
                'success': False,
                'message': 'Your account is not assigned to a hospital.'
            }, status=status.HTTP_403_FORBIDDEN)

        if serializer.validated_data['requester_hospital'].id != hospital.id:
            return Response({
                'success': False,
                'message': 'You can only create requests for your assigned hospital.'
            }, status=status.HTTP_403_FORBIDDEN)

    resource_request = serializer.save(requested_by=user)

    receiving_staff = User.objects.filter(
        is_active=True,
        profile__role='Hospital Staff',
        profile__hospital=resource_request.receiving_hospital
    )

    for staff_user in receiving_staff:

        create_notification(
            staff_user,
            'New Hospital Resource Request',
            (
                f'{resource_request.requester_hospital.name} requested '
                f'{resource_request.requested_quantity} '
                f'{resource_request.unit} of '
                f'{resource_request.resource_name}.'
            ),
            'Hospital'
        )

    notify_role(
        'DGHS Admin',
        'New Resource Request',
        (
            f'{resource_request.requester_hospital.name} requested '
            f'{resource_request.resource_name} from '
            f'{resource_request.receiving_hospital.name}.'
        ),
        'Hospital'
    )

    return Response({
        'success': True,
        'message': 'Resource request sent successfully!',
        'request': HospitalResourceRequestSerializer(resource_request).data
    }, status=status.HTTP_201_CREATED)


# =====================================================
# RESOURCE REQUEST DETAIL / REVIEW / STATUS UPDATE
# =====================================================

@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def resource_request_detail(request, pk):

    user = request.user
    role = get_user_role(user)

    if role not in ['Hospital Staff', 'DGHS Admin']:
        return Response({
            'success': False,
            'message': 'You do not have permission to access resource requests.'
        }, status=status.HTTP_403_FORBIDDEN)

    resource_request = get_object_or_404(
        HospitalResourceRequest.objects.select_related(
            'requester_hospital',
            'receiving_hospital',
            'requested_by',
            'reviewed_by'
        ),
        pk=pk
    )

    if role == 'Hospital Staff':

        hospital_id = user.profile.hospital_id

        if not hospital_id:
            return Response({
                'success': False,
                'message': 'Your account is not assigned to a hospital.'
            }, status=status.HTTP_403_FORBIDDEN)

        belongs_to_hospital = (
            resource_request.requester_hospital_id == hospital_id
            or resource_request.receiving_hospital_id == hospital_id
        )

        if not belongs_to_hospital:
            return Response({
                'success': False,
                'message': 'You cannot access another hospital resource request.'
            }, status=status.HTTP_403_FORBIDDEN)

    if request.method == 'GET':
        return Response({
            'success': True,
            'request': HospitalResourceRequestSerializer(resource_request).data
        })

    if role == 'Hospital Staff':

        if resource_request.receiving_hospital_id != user.profile.hospital_id:
            return Response({
                'success': False,
                'message': 'Only the receiving hospital can review this request.'
            }, status=status.HTTP_403_FORBIDDEN)

    new_status = request.data.get('status')

    if new_status not in [
        'Accepted',
        'Rejected',
        'In Transit',
        'Completed',
        'Cancelled'
    ]:
        return Response({
            'success': False,
            'message': 'Invalid resource request status.'
        }, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():

        locked_request = get_object_or_404(
            HospitalResourceRequest.objects.select_for_update(),
            pk=pk
        )

        current_status = locked_request.status

        if new_status in ['Accepted', 'Rejected']:

            if current_status != 'Pending':
                return Response({
                    'success': False,
                    'message': 'Only pending requests can be accepted or rejected.'
                }, status=status.HTTP_400_BAD_REQUEST)

        elif new_status == 'In Transit':

            if current_status != 'Accepted':
                return Response({
                    'success': False,
                    'message': 'Only accepted requests can move to In Transit.'
                }, status=status.HTTP_400_BAD_REQUEST)

        elif new_status == 'Completed':

            if current_status != 'In Transit':
                return Response({
                    'success': False,
                    'message': 'Only in-transit requests can be completed.'
                }, status=status.HTTP_400_BAD_REQUEST)

        elif new_status == 'Cancelled':

            if current_status not in ['Pending', 'Accepted']:
                return Response({
                    'success': False,
                    'message': 'This request cannot be cancelled.'
                }, status=status.HTTP_400_BAD_REQUEST)

        if new_status == 'Accepted':

            matching_resource = (
                HospitalResource.objects
                .select_for_update()
                .filter(
                    hospital=locked_request.receiving_hospital,
                    resource_type=locked_request.resource_type,
                    resource_name__iexact=locked_request.resource_name,
                    is_available=True
                )
                .first()
            )

            if not matching_resource:
                return Response({
                    'success': False,
                    'message': 'Requested resource is not available at the receiving hospital.'
                }, status=status.HTTP_400_BAD_REQUEST)

            if matching_resource.available_quantity < locked_request.requested_quantity:
                return Response({
                    'success': False,
                    'message': 'Insufficient resource quantity available.',
                    'available_quantity': matching_resource.available_quantity,
                    'requested_quantity': locked_request.requested_quantity
                }, status=status.HTTP_400_BAD_REQUEST)

            matching_resource.available_quantity -= (
                locked_request.requested_quantity
            )

            if matching_resource.available_quantity == 0:
                matching_resource.is_available = False

            matching_resource.save()

        if new_status == 'Cancelled' and current_status == 'Accepted':

            matching_resource = (
                HospitalResource.objects
                .select_for_update()
                .filter(
                    hospital=locked_request.receiving_hospital,
                    resource_type=locked_request.resource_type,
                    resource_name__iexact=locked_request.resource_name
                )
                .first()
            )

            if matching_resource:

                matching_resource.available_quantity = min(
                    matching_resource.total_quantity,
                    matching_resource.available_quantity
                    + locked_request.requested_quantity
                )

                matching_resource.is_available = (
                    matching_resource.available_quantity > 0
                )

                matching_resource.save()

        locked_request.status = new_status
        locked_request.reviewed_by = user

        locked_request.response_notes = request.data.get(
            'response_notes',
            locked_request.response_notes
        )

        locked_request.save()

    create_notification(
        resource_request.requested_by,
        f'Resource Request {new_status}',
        (
            f'Your request for {resource_request.resource_name} '
            f'has been {new_status.lower()}.'
        ),
        'Hospital'
    )

    return Response({
        'success': True,
        'message': f'Resource request status updated to {new_status}.',
        'request': HospitalResourceRequestSerializer(resource_request).data
    })


# =====================================================
# AMBULANCE GPS LOCATION UPDATE
# =====================================================

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def ambulance_location(request):

    user = request.user
    role = get_user_role(user)

    if role != 'Ambulance Crew':
        return Response({
            'success': False,
            'message': 'Only Ambulance Crew can access this endpoint.'
        }, status=status.HTTP_403_FORBIDDEN)

    if request.method == 'GET':

        location = AmbulanceLocation.objects.filter(
            ambulance_crew=user
        ).first()

        if not location:
            return Response({
                'success': True,
                'message': 'No GPS location has been recorded yet.',
                'location': None
            })

        return Response({
            'success': True,
            'location': {
                'latitude': location.latitude,
                'longitude': location.longitude,
                'accuracy': location.accuracy,
                'speed': location.speed,
                'heading': location.heading,
                'is_tracking': location.is_tracking,
                'updated_at': location.updated_at,
            }
        })

    is_tracking = request.data.get('is_tracking', True)

    if isinstance(is_tracking, str):
        is_tracking = is_tracking.lower() in ['true', '1', 'yes']

    if not is_tracking:

        location = AmbulanceLocation.objects.filter(
            ambulance_crew=user
        ).first()

        if location:

            location.is_tracking = False

            location.save(
                update_fields=['is_tracking', 'updated_at']
            )

        return Response({
            'success': True,
            'message': 'GPS tracking stopped successfully.'
        })

    try:

        latitude = float(request.data.get('latitude'))
        longitude = float(request.data.get('longitude'))

        if not -90 <= latitude <= 90:
            raise ValueError()

        if not -180 <= longitude <= 180:
            raise ValueError()

        accuracy = request.data.get('accuracy')
        speed = request.data.get('speed')
        heading = request.data.get('heading')

        accuracy = float(accuracy) if accuracy is not None else None
        speed = float(speed) if speed is not None else None
        heading = float(heading) if heading is not None else None

        if accuracy is not None and accuracy < 0:
            raise ValueError()

        if speed is not None and speed < 0:
            raise ValueError()

        if heading is not None and not 0 <= heading <= 360:
            raise ValueError()

    except (ValueError, TypeError):

        return Response({
            'success': False,
            'message': 'Invalid GPS coordinates or location values.'
        }, status=status.HTTP_400_BAD_REQUEST)

    location, created = AmbulanceLocation.objects.update_or_create(
        ambulance_crew=user,
        defaults={
            'latitude': latitude,
            'longitude': longitude,
            'accuracy': accuracy,
            'speed': speed,
            'heading': heading,
            'is_tracking': True,
        }
    )

    return Response({
        'success': True,
        'message': 'Ambulance GPS location updated successfully!',
        'location': {
            'latitude': location.latitude,
            'longitude': location.longitude,
            'accuracy': location.accuracy,
            'speed': location.speed,
            'heading': location.heading,
            'is_tracking': location.is_tracking,
            'updated_at': location.updated_at,
        }
    })


# =====================================================
# DGHS ADMIN - ALL LIVE AMBULANCE LOCATIONS
# =====================================================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ambulance_locations(request):

    if get_user_role(request.user) != 'DGHS Admin':
        return Response({
            'success': False,
            'message': 'Only DGHS Admin can view all ambulance locations.'
        }, status=status.HTTP_403_FORBIDDEN)

    locations = AmbulanceLocation.objects.select_related(
        'ambulance_crew',
        'ambulance_crew__profile',
        'referral'
    ).filter(
        is_tracking=True
    ).order_by('-updated_at')

    data = []

    for location in locations:

        crew = location.ambulance_crew
        profile = crew.profile

        is_available = get_ambulance_availability(crew)

        data.append({
            'ambulance_crew_id': crew.id,
            'username': crew.username,
            'first_name': crew.first_name,
            'last_name': crew.last_name,
            'full_name': get_full_name(crew),
            'phone': profile.phone,
            'ambulance_vehicle_number': profile.ambulance_vehicle_number,
            'is_available': is_available,
            'is_approved': profile.is_approved,
            'availability_status': (
                'Available' if is_available else 'Busy'
            ),
            'referral_id': location.referral_id,
            'patient_name': (
                location.referral.patient_name
                if location.referral else None
            ),
            'latitude': location.latitude,
            'longitude': location.longitude,
            'accuracy': location.accuracy,
            'speed': location.speed,
            'heading': location.heading,
            'is_tracking': location.is_tracking,
            'updated_at': location.updated_at,
        })

    return Response({
        'success': True,
        'count': len(data),
        'locations': data
    })


# =====================================================
# AMBULANCE CREW AVAILABILITY
# =====================================================

@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def ambulance_availability(request):

    user = request.user

    if get_user_role(user) != 'Ambulance Crew':
        return Response({
            'success': False,
            'message': 'Only Ambulance Crew can update their availability.'
        }, status=status.HTTP_403_FORBIDDEN)

    profile = user.profile

    if request.method == 'GET':

        is_available = get_ambulance_availability(user)

        return Response({
            'success': True,
            'is_available': is_available,
            'availability_status': (
                'Available' if is_available else 'Busy'
            ),
            'is_approved': profile.is_approved,
            'has_active_assignment': has_active_ambulance_assignment(user)
        })

    if not profile.is_approved:
        return Response({
            'success': False,
            'message': 'Your ambulance crew account is waiting for hospital approval.'
        }, status=status.HTTP_403_FORBIDDEN)

    raw_value = request.data.get('is_available')

    if isinstance(raw_value, bool):

        new_availability = raw_value

    elif isinstance(raw_value, str) and raw_value.lower() in [
        'true',
        'false'
    ]:

        new_availability = raw_value.lower() == 'true'

    else:

        return Response({
            'success': False,
            'message': 'Please provide is_available as true or false.'
        }, status=status.HTTP_400_BAD_REQUEST)

    if new_availability and has_active_ambulance_assignment(user):
        return Response({
            'success': False,
            'message': (
                'You cannot become available while you have '
                'an active ambulance assignment.'
            )
        }, status=status.HTTP_400_BAD_REQUEST)

    profile.is_available = new_availability
    profile.save(update_fields=['is_available'])

    status_text = 'Available' if new_availability else 'Busy'

    return Response({
        'success': True,
        'message': f'Your ambulance status is now {status_text}.',
        'is_available': new_availability,
        'availability_status': status_text
    })


# =====================================================
# AMBULANCE CREW LIST
# DOCTOR AND DGHS ADMIN
# =====================================================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ambulance_crew_list(request):

    role = get_user_role(request.user)

    if role not in ['DGHS Admin', 'Doctor']:
        return Response({
            'success': False,
            'message': 'You do not have permission to view ambulance crews.'
        }, status=status.HTTP_403_FORBIDDEN)

    crews = User.objects.filter(
        is_active=True,
        profile__role='Ambulance Crew'
    ).select_related('profile').order_by(
        'first_name',
        'last_name',
        'username'
    )

    if role == 'Doctor':

        hospital_id = request.user.profile.hospital_id

        if not hospital_id:
            return Response({
                'success': False,
                'message': 'Your account is not assigned to a hospital.'
            }, status=status.HTTP_403_FORBIDDEN)

        crews = crews.filter(
            profile__hospital_id=hospital_id
        )

    data = []

    for crew in crews:

        active_assignment = AmbulanceAssignment.objects.filter(
            ambulance_crew=crew,
            status__in=ACTIVE_AMBULANCE_STATUSES
        ).select_related('referral').first()

        is_available = (
            crew.profile.is_approved
            and crew.profile.is_available
            and active_assignment is None
        )

        data.append({
            'id': crew.id,
            'username': crew.username,
            'first_name': crew.first_name,
            'last_name': crew.last_name,
            'full_name': get_full_name(crew),
            'phone': crew.profile.phone,
            'hospital_id': crew.profile.hospital_id,
            'hospital_name': (
                crew.profile.hospital.name
                if crew.profile.hospital else None
            ),
            'ambulance_vehicle_number': (
                crew.profile.ambulance_vehicle_number
            ),
            'is_approved': crew.profile.is_approved,
            'is_available': is_available,
            'availability_status': (
                'Available' if is_available else 'Busy'
            ),
            'active_referral_id': (
                active_assignment.referral_id
                if active_assignment else None
            ),
            'active_assignment_status': (
                active_assignment.status
                if active_assignment else None
            )
        })

    return Response({
        'success': True,
        'count': len(data),
        'crews': data
    })


# =====================================================
# AMBULANCE CREW APPROVAL
# HOSPITAL STAFF / DGHS ADMIN
# =====================================================

@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def ambulance_crew_approval(request, pk):

    user = request.user
    role = get_user_role(user)

    if role not in ['Hospital Staff', 'DGHS Admin']:
        return Response({
            'success': False,
            'message': 'Only Hospital Staff and DGHS Admin can approve ambulance crews.'
        }, status=status.HTTP_403_FORBIDDEN)

    crew = get_object_or_404(
        User.objects.select_related('profile', 'profile__hospital'),
        pk=pk,
        profile__role='Ambulance Crew'
    )

    if role == 'Hospital Staff':

        hospital_id = user.profile.hospital_id

        if not hospital_id:
            return Response({
                'success': False,
                'message': 'Your account is not assigned to a hospital.'
            }, status=status.HTTP_403_FORBIDDEN)

        if crew.profile.hospital_id != hospital_id:
            return Response({
                'success': False,
                'message': 'You can only approve crews belonging to your hospital.'
            }, status=status.HTTP_403_FORBIDDEN)

    raw_value = request.data.get('is_approved')

    if isinstance(raw_value, bool):

        approved = raw_value

    elif isinstance(raw_value, str) and raw_value.lower() in [
        'true',
        'false'
    ]:

        approved = raw_value.lower() == 'true'

    else:

        return Response({
            'success': False,
            'message': 'Please provide is_approved as true or false.'
        }, status=status.HTTP_400_BAD_REQUEST)

    crew.profile.is_approved = approved

    if not approved:
        crew.profile.is_available = False

    crew.profile.save(
        update_fields=['is_approved', 'is_available']
    )

    create_notification(
        crew,
        'Ambulance Crew Account Update',
        (
            'Your ambulance crew account has been approved.'
            if approved
            else 'Your ambulance crew approval has been revoked.'
        ),
        'Ambulance'
    )

    return Response({
        'success': True,
        'message': (
            'Ambulance crew approved successfully.'
            if approved
            else 'Ambulance crew approval revoked.'
        ),
        'crew': {
            'id': crew.id,
            'username': crew.username,
            'full_name': get_full_name(crew),
            'hospital_id': crew.profile.hospital_id,
            'hospital_name': (
                crew.profile.hospital.name
                if crew.profile.hospital else None
            ),
            'is_approved': crew.profile.is_approved,
            'is_available': get_ambulance_availability(crew),
        }
    })


# =====================================================
# AMBULANCE REQUEST LIST AND DISPATCH
# =====================================================

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def ambulance_request_list_create(request):

    user = request.user
    role = get_user_role(user)

    # -----------------------------------------------
    # GET REQUESTS
    # -----------------------------------------------

    if request.method == 'GET':

        requests = AmbulanceRequest.objects.select_related(
            'referral',
            'referral__referring_hospital',
            'referral__receiving_hospital',
            'ambulance_crew',
            'ambulance_crew__profile',
            'assignment',
            'requested_by'
        ).order_by('-created_at')

        if role == 'Ambulance Crew':

            requests = requests.filter(
                ambulance_crew=user
            )

        elif role == 'Hospital Staff':

            hospital_id = user.profile.hospital_id

            if not hospital_id:
                return Response({
                    'success': False,
                    'message': 'Your account is not assigned to a hospital.'
                }, status=status.HTTP_403_FORBIDDEN)

            requests = requests.filter(
                referral__referring_hospital_id=hospital_id
            )

        elif role != 'DGHS Admin':

            return Response({
                'success': False,
                'message': 'You do not have permission to view ambulance requests.'
            }, status=status.HTTP_403_FORBIDDEN)

        request_status = request.query_params.get('status')

        if request_status:
            requests = requests.filter(status=request_status)

        data = [
            serialize_ambulance_request(item)
            for item in requests
        ]

        return Response({
            'success': True,
            'count': len(data),
            'requests': data
        })

    # -----------------------------------------------
    # POST: DISPATCH REQUESTS
    # -----------------------------------------------

    if role not in ['Hospital Staff', 'DGHS Admin']:
        return Response({
            'success': False,
            'message': 'Only Hospital Staff or DGHS Admin can dispatch ambulance requests.'
        }, status=status.HTTP_403_FORBIDDEN)

    referral_id = request.data.get('referral')

    if not referral_id:
        return Response({
            'success': False,
            'message': 'Referral ID is required.'
        }, status=status.HTTP_400_BAD_REQUEST)

    referral = get_object_or_404(
        Referral.objects.select_related(
            'referring_hospital',
            'receiving_hospital'
        ),
        pk=referral_id
    )

    if role == 'Hospital Staff':

        if referral.referring_hospital_id != user.profile.hospital_id:
            return Response({
                'success': False,
                'message': (
                    'Only the referring hospital can dispatch '
                    'ambulance requests.'
                )
            }, status=status.HTTP_403_FORBIDDEN)

    result = dispatch_ambulance_requests(
        referral,
        user
    )

    if not result['success']:

        return Response({
            'success': False,
            'message': result['message'],
            'created_count': result['created_count']
        }, status=status.HTTP_400_BAD_REQUEST)

    return Response({
        'success': True,
        'message': result['message'],
        'created_count': result['created_count'],
        'referral_id': referral.id
    }, status=status.HTTP_201_CREATED)


# =====================================================
# AMBULANCE REQUEST DETAIL
# ACCEPT / REJECT
# =====================================================

@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def ambulance_request_detail(request, pk):

    ambulance_request = get_object_or_404(
        AmbulanceRequest.objects.select_related(
            'referral',
            'referral__referring_hospital',
            'referral__receiving_hospital',
            'ambulance_crew',
            'ambulance_crew__profile',
            'assignment',
            'requested_by'
        ),
        pk=pk
    )

    user = request.user
    role = get_user_role(user)

    # -----------------------------------------------
    # PERMISSIONS
    # -----------------------------------------------

    allowed = False

    if role == 'DGHS Admin':

        allowed = True

    elif role == 'Ambulance Crew':

        allowed = ambulance_request.ambulance_crew_id == user.id

    elif role == 'Hospital Staff':

        allowed = (
            ambulance_request.referral.referring_hospital_id
            == user.profile.hospital_id
        )

    if not allowed:
        return Response({
            'success': False,
            'message': 'You do not have permission to access this ambulance request.'
        }, status=status.HTTP_403_FORBIDDEN)

    if request.method == 'GET':

        return Response({
            'success': True,
            'request': serialize_ambulance_request(ambulance_request)
        })

    # Only crew can accept or reject.
    if role != 'Ambulance Crew':

        return Response({
            'success': False,
            'message': 'Only the assigned ambulance crew can accept or reject this request.'
        }, status=status.HTTP_403_FORBIDDEN)

    new_status = request.data.get('status')

    if new_status not in ['Accepted', 'Rejected']:

        return Response({
            'success': False,
            'message': 'Status must be Accepted or Rejected.'
        }, status=status.HTTP_400_BAD_REQUEST)

    referral = ambulance_request.referral

    # -----------------------------------------------
    # ACCEPT / REJECT TRANSACTION
    # -----------------------------------------------

    with transaction.atomic():

        locked_request = (
            AmbulanceRequest.objects
            .select_for_update()
            .select_related('referral', 'ambulance_crew')
            .get(pk=pk)
        )

        locked_referral = Referral.objects.select_for_update().get(
            pk=locked_request.referral_id
        )

        locked_profile = UserProfile.objects.select_for_update().get(
            user=user
        )

        if locked_request.status != 'Pending':

            return Response({
                'success': False,
                'message': 'This ambulance request is no longer pending.',
                'current_status': locked_request.status
            }, status=status.HTTP_409_CONFLICT)

        if locked_referral.status != 'Accepted':

            return Response({
                'success': False,
                'message': 'This referral is no longer waiting for an ambulance.',
                'current_referral_status': locked_referral.status
            }, status=status.HTTP_400_BAD_REQUEST)

        if not locked_profile.is_approved:

            return Response({
                'success': False,
                'message': 'Your ambulance crew account is not approved.'
            }, status=status.HTTP_403_FORBIDDEN)

        if (
            locked_profile.hospital_id
            != locked_referral.referring_hospital_id
        ):

            return Response({
                'success': False,
                'message': 'You do not belong to the referring hospital.'
            }, status=status.HTTP_403_FORBIDDEN)

        if new_status == 'Rejected':

            locked_request.status = 'Rejected'
            locked_request.responded_at = timezone.now()
            locked_request.save(
                update_fields=['status', 'responded_at']
            )

            remaining_requests = AmbulanceRequest.objects.filter(
                referral=locked_referral,
                status='Pending'
            ).exclude(pk=locked_request.pk).exists()

            if not remaining_requests:

                notify_hospital_staff(
                    locked_referral.referring_hospital_id,
                    'All Ambulance Requests Rejected',
                    (
                        f'All ambulance crews rejected the request '
                        f'for {locked_referral.patient_name}. '
                        f'Please dispatch another request.'
                    ),
                    'Ambulance',
                    locked_referral
                )

                notify_role(
                    'DGHS Admin',
                    'Ambulance Request Needs Re-dispatch',
                    (
                        f'All ambulance crews rejected the request '
                        f'for {locked_referral.patient_name}.'
                    ),
                    'Ambulance',
                    locked_referral
                )

        else:

            if not locked_profile.is_available:

                return Response({
                    'success': False,
                    'message': 'You are currently marked as Busy.'
                }, status=status.HTTP_400_BAD_REQUEST)

            active_assignment = AmbulanceAssignment.objects.filter(
                ambulance_crew=user,
                status__in=ACTIVE_AMBULANCE_STATUSES
            ).exists()

            if active_assignment:

                return Response({
                    'success': False,
                    'message': 'You already have an active ambulance assignment.'
                }, status=status.HTTP_400_BAD_REQUEST)

            referral_has_assignment = AmbulanceAssignment.objects.filter(
                referral=locked_referral,
                status__in=ACTIVE_AMBULANCE_STATUSES
            ).exists()

            if referral_has_assignment:

                return Response({
                    'success': False,
                    'message': 'Another ambulance crew has already accepted this referral.'
                }, status=status.HTTP_409_CONFLICT)

            assignment = AmbulanceAssignment.objects.create(
                referral=locked_referral,
                ambulance_crew=user,
                assigned_by=locked_request.requested_by,
                status='Accepted'
            )

            locked_request.status = 'Accepted'
            locked_request.responded_at = timezone.now()
            locked_request.assignment = assignment

            locked_request.save(
                update_fields=[
                    'status',
                    'responded_at',
                    'assignment'
                ]
            )

            # First accepted crew wins.
            # All other pending requests are expired.
            AmbulanceRequest.objects.filter(
                referral=locked_referral,
                status='Pending'
            ).exclude(
                pk=locked_request.pk
            ).update(
                status='Expired',
                responded_at=timezone.now()
            )

            locked_profile.is_available = False
            locked_profile.save(
                update_fields=['is_available']
            )

            locked_referral.status = 'Ambulance Assigned'
            locked_referral.save(
                update_fields=['status', 'updated_at']
            )

            AmbulanceLocation.objects.filter(
                ambulance_crew=user
            ).update(
                referral=locked_referral
            )

    # -----------------------------------------------
    # NOTIFICATIONS
    # -----------------------------------------------

    if new_status == 'Accepted':

        create_notification(
            locked_referral.created_by,
            'Ambulance Accepted',
            (
                f'{get_full_name(user)} accepted the ambulance '
                f'transfer for {locked_referral.patient_name}.'
            ),
            'Ambulance',
            locked_referral
        )

        notify_hospital_staff(
            locked_referral.referring_hospital_id,
            'Ambulance Crew Accepted',
            (
                f'{get_full_name(user)} accepted the transfer '
                f'for {locked_referral.patient_name}.'
            ),
            'Ambulance',
            locked_referral
        )

        notify_hospital_staff(
            locked_referral.receiving_hospital_id,
            'Ambulance Assigned',
            (
                f'An ambulance has accepted the transfer '
                f'for {locked_referral.patient_name}.'
            ),
            'Ambulance',
            locked_referral
        )

        notify_patient(
            locked_referral,
            'Ambulance Assigned',
            'An ambulance crew has accepted your transfer.',
            'Ambulance'
        )

        notify_role(
            'DGHS Admin',
            'Ambulance Assignment Accepted',
            (
                f'{get_full_name(user)} accepted the transfer '
                f'for {locked_referral.patient_name}.'
            ),
            'Ambulance',
            locked_referral
        )

    else:

        create_notification(
            locked_referral.created_by,
            'Ambulance Request Rejected',
            (
                f'{get_full_name(user)} rejected the ambulance '
                f'request for {locked_referral.patient_name}.'
            ),
            'Ambulance',
            locked_referral
        )

    return Response({
        'success': True,
        'message': (
            'Ambulance request accepted successfully!'
            if new_status == 'Accepted'
            else 'Ambulance request rejected successfully.'
        ),
        'request': serialize_ambulance_request(locked_request),
        'assignment': (
            AmbulanceAssignmentSerializer(assignment).data
            if new_status == 'Accepted'
            else None
        ),
        'referral': ReferralSerializer(locked_referral).data
    })


# =====================================================
# AMBULANCE ASSIGNMENT LIST AND CREATE
# =====================================================

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def ambulance_assignment_list_create(request):

    user = request.user
    role = get_user_role(user)

    if request.method == 'GET':

        assignments = AmbulanceAssignment.objects.select_related(
            'referral',
            'ambulance_crew',
            'assigned_by',
            'referral__receiving_hospital',
            'referral__referring_hospital'
        ).order_by('-assigned_at')

        if role == 'DGHS Admin':

            pass

        elif role == 'Ambulance Crew':

            assignments = assignments.filter(
                ambulance_crew=user
            )

        elif role == 'Doctor':

            assignments = assignments.filter(
                referral__created_by=user
            )

        elif role == 'Hospital Staff':

            hospital_id = user.profile.hospital_id

            if not hospital_id:
                return Response({
                    'success': False,
                    'message': 'Your account is not assigned to a hospital.'
                }, status=status.HTTP_403_FORBIDDEN)

            assignments = assignments.filter(
                models.Q(referral__referring_hospital_id=hospital_id)
                | models.Q(referral__receiving_hospital_id=hospital_id)
            )

        elif role == 'Patient / Attendant':

            assignments = assignments.filter(
                referral__phone=user.profile.phone
            )

        else:

            return Response({
                'success': False,
                'message': 'You do not have permission to view assignments.'
            }, status=status.HTTP_403_FORBIDDEN)

        assignment_status = request.query_params.get('status')

        if assignment_status:
            assignments = assignments.filter(status=assignment_status)

        serializer = AmbulanceAssignmentSerializer(
            assignments,
            many=True
        )

        return Response({
            'success': True,
            'count': assignments.count(),
            'assignments': serializer.data
        })

    # Manual assignment retained for DGHS Admin.
    if role != 'DGHS Admin':

        return Response({
            'success': False,
            'message': 'Only DGHS Admin can manually assign ambulances.'
        }, status=status.HTTP_403_FORBIDDEN)

    serializer = AmbulanceAssignmentSerializer(data=request.data)

    if not serializer.is_valid():

        return Response({
            'success': False,
            'errors': serializer.errors
        }, status=status.HTTP_400_BAD_REQUEST)

    referral = serializer.validated_data['referral']
    ambulance_crew = serializer.validated_data['ambulance_crew']

    try:

        with transaction.atomic():

            locked_referral = Referral.objects.select_for_update().get(
                pk=referral.pk
            )

            locked_profile = UserProfile.objects.select_for_update().get(
                user=ambulance_crew
            )

            if locked_referral.status != 'Accepted':

                return Response({
                    'success': False,
                    'message': 'Only accepted referrals can receive an ambulance assignment.',
                    'current_referral_status': locked_referral.status
                }, status=status.HTTP_400_BAD_REQUEST)

            if not locked_profile.is_approved:

                return Response({
                    'success': False,
                    'message': 'This ambulance crew is not approved.'
                }, status=status.HTTP_400_BAD_REQUEST)

            if (
                locked_profile.hospital_id
                != locked_referral.referring_hospital_id
            ):

                return Response({
                    'success': False,
                    'message': 'Ambulance crew must belong to the referring hospital.'
                }, status=status.HTTP_400_BAD_REQUEST)

            if has_active_ambulance_assignment(ambulance_crew):

                return Response({
                    'success': False,
                    'message': 'This ambulance crew already has an active assignment.'
                }, status=status.HTTP_400_BAD_REQUEST)

            if not locked_profile.is_available:

                return Response({
                    'success': False,
                    'message': 'This ambulance crew is currently Busy.'
                }, status=status.HTTP_400_BAD_REQUEST)

            assignment = serializer.save(
                assigned_by=user,
                status='Assigned'
            )

            locked_profile.is_available = False
            locked_profile.save(update_fields=['is_available'])

            locked_referral.status = 'Ambulance Assigned'
            locked_referral.save(update_fields=['status', 'updated_at'])

            AmbulanceLocation.objects.filter(
                ambulance_crew=ambulance_crew
            ).update(referral=locked_referral)

            # Close any pending requests for this referral.
            AmbulanceRequest.objects.filter(
                referral=locked_referral,
                status='Pending'
            ).update(
                status='Expired',
                responded_at=timezone.now()
            )

    except Referral.DoesNotExist:

        return Response({
            'success': False,
            'message': 'Referral not found.'
        }, status=status.HTTP_404_NOT_FOUND)

    create_notification(
        ambulance_crew,
        'New Ambulance Assignment',
        (
            f'You have been assigned to transfer '
            f'{locked_referral.patient_name}.'
        ),
        'Ambulance',
        locked_referral
    )

    create_notification(
        locked_referral.created_by,
        'Ambulance Assigned',
        (
            f'An ambulance has been assigned for '
            f'{locked_referral.patient_name}.'
        ),
        'Ambulance',
        locked_referral
    )

    notify_patient(
        locked_referral,
        'Ambulance Assigned',
        'An ambulance has been assigned for your transfer.',
        'Ambulance'
    )

    return Response({
        'success': True,
        'message': 'Ambulance assigned successfully!',
        'assignment': AmbulanceAssignmentSerializer(assignment).data,
        'referral': ReferralSerializer(locked_referral).data
    }, status=status.HTTP_201_CREATED)


# =====================================================
# AMBULANCE ASSIGNMENT DETAIL / STATUS UPDATE
# =====================================================

@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def ambulance_assignment_detail(request, pk):

    user = request.user
    role = get_user_role(user)

    assignment = get_object_or_404(
        AmbulanceAssignment.objects.select_related(
            'referral',
            'ambulance_crew',
            'assigned_by',
            'referral__created_by',
            'referral__receiving_hospital',
            'referral__referring_hospital'
        ),
        pk=pk
    )

    allowed = False

    if role == 'DGHS Admin':

        allowed = True

    elif role == 'Ambulance Crew':

        allowed = assignment.ambulance_crew_id == user.id

    elif role == 'Doctor':

        allowed = assignment.referral.created_by_id == user.id

    elif role == 'Patient / Attendant':

        allowed = assignment.referral.phone == user.profile.phone

    elif role == 'Hospital Staff':

        hospital_id = user.profile.hospital_id

        allowed = (
            hospital_id is not None
            and (
                assignment.referral.referring_hospital_id == hospital_id
                or assignment.referral.receiving_hospital_id == hospital_id
            )
        )

    if not allowed:

        return Response({
            'success': False,
            'message': 'You do not have permission to access this assignment.'
        }, status=status.HTTP_403_FORBIDDEN)

    if request.method == 'GET':

        return Response({
            'success': True,
            'assignment': AmbulanceAssignmentSerializer(assignment).data
        })

    new_status = request.data.get('status')

    if not new_status:

        return Response({
            'success': False,
            'message': 'Assignment status is required.'
        }, status=status.HTTP_400_BAD_REQUEST)

    if role == 'DGHS Admin':

        if new_status != 'Cancelled':

            return Response({
                'success': False,
                'message': 'DGHS Admin can only cancel an assignment through this endpoint.'
            }, status=status.HTTP_400_BAD_REQUEST)

    elif role != 'Ambulance Crew':

        return Response({
            'success': False,
            'message': 'Only the assigned Ambulance Crew can update transfer status.'
        }, status=status.HTTP_403_FORBIDDEN)

    if role == 'Ambulance Crew':

        expected_status = AMBULANCE_STATUS_TRANSITIONS.get(
            assignment.status
        )

        if new_status != expected_status:

            return Response({
                'success': False,
                'message': 'Invalid assignment status transition.',
                'current_status': assignment.status,
                'expected_status': expected_status
            }, status=status.HTTP_400_BAD_REQUEST)

    elif role == 'DGHS Admin':

        if assignment.status in ['Completed', 'Cancelled']:

            return Response({
                'success': False,
                'message': 'This assignment is already closed.'
            }, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():

        locked_assignment = (
            AmbulanceAssignment.objects
            .select_for_update()
            .select_related('referral', 'ambulance_crew')
            .get(pk=pk)
        )

        locked_referral = Referral.objects.select_for_update().get(
            pk=locked_assignment.referral_id
        )

        locked_profile = UserProfile.objects.select_for_update().get(
            user=locked_assignment.ambulance_crew
        )

        if locked_assignment.status != assignment.status:

            return Response({
                'success': False,
                'message': 'Assignment was updated by another request. Please refresh.'
            }, status=status.HTTP_409_CONFLICT)

        locked_assignment.status = new_status

        if new_status in ['Completed', 'Cancelled']:
            locked_assignment.completed_at = timezone.now()

        if 'notes' in request.data:
            locked_assignment.notes = request.data.get('notes', '')

        locked_assignment.save()

        if new_status in ['Completed', 'Cancelled']:

            locked_profile.is_available = True

        else:

            locked_profile.is_available = False

        locked_profile.save(update_fields=['is_available'])

        if new_status == 'Cancelled':

            locked_referral.status = 'Accepted'

            AmbulanceLocation.objects.filter(
                ambulance_crew=locked_assignment.ambulance_crew
            ).update(referral=None)

        else:

            locked_referral.status = new_status

            if new_status == 'Completed':

                AmbulanceLocation.objects.filter(
                    ambulance_crew=locked_assignment.ambulance_crew
                ).update(referral=None)

        locked_referral.save()

    notification_title = (
        'Ambulance Assignment Cancelled'
        if new_status == 'Cancelled'
        else 'Ambulance Transfer Update'
    )

    notification_message = (
        f'The ambulance assignment for {locked_referral.patient_name} '
        f'has been cancelled.'
        if new_status == 'Cancelled'
        else (
            f'{locked_referral.patient_name} transfer status '
            f'is now {new_status}.'
        )
    )

    create_notification(
        locked_referral.created_by,
        notification_title,
        notification_message,
        'Ambulance',
        locked_referral
    )

    notify_patient(
        locked_referral,
        notification_title,
        notification_message,
        'Ambulance'
    )

    notify_hospital_staff(
        locked_referral.referring_hospital_id,
        notification_title,
        notification_message,
        'Ambulance',
        locked_referral
    )

    notify_hospital_staff(
        locked_referral.receiving_hospital_id,
        notification_title,
        notification_message,
        'Ambulance',
        locked_referral
    )

    notify_role(
        'DGHS Admin',
        notification_title,
        notification_message,
        'Ambulance',
        locked_referral
    )

    return Response({
        'success': True,
        'message': f'Assignment status updated to {new_status}.',
        'assignment': AmbulanceAssignmentSerializer(locked_assignment).data,
        'referral': ReferralSerializer(locked_referral).data,
        'ambulance_availability': (
            'Available' if locked_profile.is_available else 'Busy'
        )
    })
# =====================================================
# TEMPORARY DOCTOR-HOSPITAL SETUP API
# =====================================================

@api_view(['POST'])
@permission_classes([AllowAny])
def assign_doctor_hospital_setup(request):

    setup_key = os.environ.get('MEDIROUTE_SETUP_KEY')

    if not setup_key:
        return Response({
            'success': False,
            'message': 'Setup API is disabled.'
        }, status=status.HTTP_403_FORBIDDEN)

    provided_key = request.headers.get('X-SETUP-KEY', '')

    if not secrets.compare_digest(provided_key, setup_key):
        return Response({
            'success': False,
            'message': 'Invalid setup key.'
        }, status=status.HTTP_403_FORBIDDEN)

    doctor_username = request.data.get('doctor_username')
    hospital_id = request.data.get('hospital_id')

    if not doctor_username or not hospital_id:
        return Response({
            'success': False,
            'message': 'doctor_username and hospital_id are required.'
        }, status=status.HTTP_400_BAD_REQUEST)

    doctor = User.objects.filter(
        username=doctor_username,
        profile__role='Doctor'
    ).first()

    if not doctor:
        return Response({
            'success': False,
            'message': 'Doctor account not found.'
        }, status=status.HTTP_404_NOT_FOUND)

    hospital = Hospital.objects.filter(
        id=hospital_id,
        is_active=True
    ).first()

    if not hospital:
        return Response({
            'success': False,
            'message': 'Active hospital not found.'
        }, status=status.HTTP_404_NOT_FOUND)

    doctor.profile.hospital = hospital
    doctor.profile.save(update_fields=['hospital'])

    return Response({
        'success': True,
        'message': 'Hospital assigned successfully!',
        'doctor': doctor.username,
        'hospital': hospital.name,
        'hospital_id': hospital.id
    }, status=status.HTTP_200_OK)
# =====================================================
# TEMPORARY DGHS ADMIN SETUP API
# =====================================================

@api_view(['POST'])
@permission_classes([AllowAny])
def create_dghs_admin_setup(request):

    setup_key = os.environ.get('MEDIROUTE_SETUP_KEY')

    if not setup_key:
        return Response({
            'success': False,
            'message': 'Setup API is disabled.'
        }, status=status.HTTP_403_FORBIDDEN)

    provided_key = request.headers.get('X-SETUP-KEY', '')

    if not secrets.compare_digest(provided_key, setup_key):
        return Response({
            'success': False,
            'message': 'Invalid setup key.'
        }, status=status.HTTP_403_FORBIDDEN)

    username = request.data.get('username')
    email = request.data.get('email')
    password = request.data.get('password')
    phone = request.data.get('phone', '')

    if not username or not email or not password:
        return Response({
            'success': False,
            'message': 'Username, email and password are required.'
        }, status=status.HTTP_400_BAD_REQUEST)

    if len(password) < 8:
        return Response({
            'success': False,
            'message': 'Password must contain at least 8 characters.'
        }, status=status.HTTP_400_BAD_REQUEST)

    if User.objects.filter(username__iexact=username).exists():
        return Response({
            'success': False,
            'message': 'Username already exists.'
        }, status=status.HTTP_400_BAD_REQUEST)

    if User.objects.filter(email__iexact=email).exists():
        return Response({
            'success': False,
            'message': 'Email already exists.'
        }, status=status.HTTP_400_BAD_REQUEST)

    admin = User.objects.create_user(
        username=username,
        email=email,
        password=password,
        first_name='MediRoute',
        last_name='Administrator'
    )

    UserProfile.objects.create(
        user=admin,
        role='DGHS Admin',
        phone=phone,
        is_approved=True,
        is_available=False
    )

    return Response({
        'success': True,
        'message': 'DGHS Admin account created successfully!',
        'username': admin.username,
        'role': admin.profile.role
    }, status=status.HTTP_201_CREATED)