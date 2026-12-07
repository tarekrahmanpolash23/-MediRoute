
from django.contrib.auth.models import User
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import (
    UserProfile,
    Hospital,
    Referral,
    Notification,
    HospitalResource,
    HospitalResourceRequest,
    AmbulanceLocation,
    AmbulanceAssignment,
)


# ==========================================
# USER REGISTRATION SERIALIZER
# ==========================================

class RegisterSerializer(serializers.ModelSerializer):

    password = serializers.CharField(write_only=True, min_length=8)

    role = serializers.ChoiceField(
        choices=[
            ('Doctor', 'Doctor'),
            ('Hospital Staff', 'Hospital Staff'),
            ('Ambulance Crew', 'Ambulance Crew'),
            ('Patient / Attendant', 'Patient / Attendant'),
        ]
    )

    phone = serializers.CharField(
        max_length=20,
        required=False,
        allow_blank=True
    )

    hospital = serializers.PrimaryKeyRelatedField(
        queryset=Hospital.objects.filter(is_active=True),
        required=False,
        allow_null=True
    )

    ambulance_vehicle_number = serializers.CharField(
        max_length=30,
        required=False,
        allow_blank=True
    )

    class Meta:
        model = User
        fields = [
            'username',
            'email',
            'password',
            'first_name',
            'last_name',
            'role',
            'phone',
            'hospital',
            'ambulance_vehicle_number',
        ]

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError(
                'This username is already taken. Please choose another.'
            )
        return value

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                'An account with this email already exists.'
            )
        return value

    def validate(self, data):

        role = data.get('role')
        hospital = data.get('hospital')
        vehicle_number = data.get(
            'ambulance_vehicle_number', ''
        ).strip()

        if role in ['Hospital Staff', 'Ambulance Crew'] and not hospital:
            raise serializers.ValidationError({
                'hospital': 'Please select your hospital.'
            })

        if role == 'Ambulance Crew' and not vehicle_number:
            raise serializers.ValidationError({
                'ambulance_vehicle_number':
                'Ambulance vehicle registration number is required.'
            })

        if role != 'Ambulance Crew':
            data['ambulance_vehicle_number'] = ''

        if role not in ['Hospital Staff', 'Ambulance Crew']:
            data['hospital'] = None

        return data

    def create(self, validated_data):

        role = validated_data.pop('role')
        phone = validated_data.pop('phone', '')
        hospital = validated_data.pop('hospital', None)

        ambulance_vehicle_number = validated_data.pop(
            'ambulance_vehicle_number', ''
        )

        user = User.objects.create_user(**validated_data)

        UserProfile.objects.create(
            user=user,
            role=role,
            phone=phone,
            hospital=hospital,
            ambulance_vehicle_number=ambulance_vehicle_number,
            is_approved=(role != 'Ambulance Crew'),
            is_available=(role == 'Ambulance Crew')
        )

        return user


# ==========================================
# JWT LOGIN SERIALIZER
# ==========================================

class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):

    def validate(self, attrs):

        data = super().validate(attrs)

        user = self.user

        try:
            profile = user.profile

            role = profile.role
            phone = profile.phone
            ambulance_vehicle_number = profile.ambulance_vehicle_number
            hospital_id = profile.hospital_id
            hospital_name = (
                profile.hospital.name if profile.hospital else None
            )
            is_approved = profile.is_approved

        except UserProfile.DoesNotExist:

            role = 'No Role Assigned'
            phone = ''
            ambulance_vehicle_number = ''
            hospital_id = None
            hospital_name = None
            is_approved = False

        data['user'] = {
            'id': user.id,
            'username': user.username,
            'email': user.email,
            'first_name': user.first_name,
            'last_name': user.last_name,
            'role': role,
            'phone': phone,
            'ambulance_vehicle_number': ambulance_vehicle_number,
            'hospital': hospital_name,
            'hospital_id': hospital_id,
            'is_approved': is_approved,
        }

        return data


# ==========================================
# HOSPITAL SERIALIZER
# ==========================================

class HospitalSerializer(serializers.ModelSerializer):

    total_icu_beds = serializers.IntegerField(
        source='icu_beds',
        required=False
    )

    class Meta:
        model = Hospital
        fields = '__all__'

        read_only_fields = [
            'id',
            'created_at',
            'updated_at',
        ]

    def validate(self, data):

        total_beds = data.get(
            'total_beds',
            getattr(self.instance, 'total_beds', 0)
        )

        available_beds = data.get(
            'available_beds',
            getattr(self.instance, 'available_beds', 0)
        )

        icu_beds = data.get(
            'icu_beds',
            getattr(self.instance, 'icu_beds', 0)
        )

        available_icu_beds = data.get(
            'available_icu_beds',
            getattr(self.instance, 'available_icu_beds', 0)
        )

        if available_beds > total_beds:
            raise serializers.ValidationError({
                'available_beds':
                'Available beds cannot exceed total beds.'
            })

        if available_icu_beds > icu_beds:
            raise serializers.ValidationError({
                'available_icu_beds':
                'Available ICU beds cannot exceed total ICU beds.'
            })

        return data


# ==========================================
# REFERRAL SERIALIZER
# ==========================================

class ReferralSerializer(serializers.ModelSerializer):

    created_by_name = serializers.CharField(
        source='created_by.username',
        read_only=True
    )

    referring_hospital_name = serializers.CharField(
        source='referring_hospital.name',
        read_only=True
    )

    receiving_hospital_name = serializers.CharField(
        source='receiving_hospital.name',
        read_only=True
    )

    class Meta:
        model = Referral
        fields = '__all__'

        read_only_fields = [
            'id',
            'created_by',
            'status',
            'created_at',
            'updated_at',
        ]

    def validate_age(self, value):

        if value < 0 or value > 120:
            raise serializers.ValidationError(
                'Patient age must be between 0 and 120.'
            )

        return value

    def validate_phone(self, value):

        if len(value.strip()) < 6:
            raise serializers.ValidationError(
                'Please provide a valid patient phone number.'
            )

        return value

    def validate(self, data):

        referring_hospital = data.get('referring_hospital')
        receiving_hospital = data.get('receiving_hospital')

        if (
            referring_hospital
            and receiving_hospital
            and referring_hospital == receiving_hospital
        ):
            raise serializers.ValidationError(
                'Referring and receiving hospitals cannot be the same.'
            )

        return data


# ==========================================
# NOTIFICATION SERIALIZER
# ==========================================

class NotificationSerializer(serializers.ModelSerializer):

    recipient_name = serializers.CharField(
        source='recipient.username',
        read_only=True
    )

    referral_patient_name = serializers.CharField(
        source='referral.patient_name',
        read_only=True
    )

    class Meta:
        model = Notification

        fields = [
            'id',
            'recipient',
            'recipient_name',
            'referral',
            'referral_patient_name',
            'title',
            'message',
            'notification_type',
            'is_read',
            'created_at',
        ]

        read_only_fields = [
            'id',
            'recipient',
            'created_at',
        ]


# ==========================================
# HOSPITAL RESOURCE SERIALIZER
# ==========================================

class HospitalResourceSerializer(serializers.ModelSerializer):

    hospital_name = serializers.CharField(
        source='hospital.name',
        read_only=True
    )

    updated_by_name = serializers.CharField(
        source='updated_by.username',
        read_only=True,
        allow_null=True
    )

    class Meta:
        model = HospitalResource

        fields = [
            'id',
            'hospital',
            'hospital_name',
            'resource_type',
            'resource_name',
            'available_quantity',
            'total_quantity',
            'unit',
            'is_available',
            'notes',
            'updated_by',
            'updated_by_name',
            'created_at',
            'updated_at',
        ]

        read_only_fields = [
            'id',
            'updated_by',
            'created_at',
            'updated_at',
        ]

    def validate(self, data):

        total_quantity = data.get(
            'total_quantity',
            getattr(self.instance, 'total_quantity', 0)
        )

        available_quantity = data.get(
            'available_quantity',
            getattr(self.instance, 'available_quantity', 0)
        )

        if available_quantity > total_quantity:
            raise serializers.ValidationError(
                'Available quantity cannot exceed total quantity.'
            )

        return data


# ==========================================
# HOSPITAL RESOURCE REQUEST SERIALIZER
# ==========================================

class HospitalResourceRequestSerializer(serializers.ModelSerializer):

    requester_hospital_name = serializers.CharField(
        source='requester_hospital.name',
        read_only=True
    )

    receiving_hospital_name = serializers.CharField(
        source='receiving_hospital.name',
        read_only=True
    )

    requested_by_name = serializers.CharField(
        source='requested_by.username',
        read_only=True
    )

    reviewed_by_name = serializers.CharField(
        source='reviewed_by.username',
        read_only=True,
        allow_null=True
    )

    class Meta:
        model = HospitalResourceRequest

        fields = [
            'id',
            'requester_hospital',
            'requester_hospital_name',
            'receiving_hospital',
            'receiving_hospital_name',
            'resource_type',
            'resource_name',
            'requested_quantity',
            'unit',
            'reason',
            'status',
            'requested_by',
            'requested_by_name',
            'reviewed_by',
            'reviewed_by_name',
            'response_notes',
            'created_at',
            'updated_at',
        ]

        read_only_fields = [
            'id',
            'status',
            'requested_by',
            'reviewed_by',
            'response_notes',
            'created_at',
            'updated_at',
        ]

    def validate_requested_quantity(self, value):

        if value <= 0:
            raise serializers.ValidationError(
                'Requested quantity must be greater than zero.'
            )

        return value

    def validate(self, data):

        requester = data.get(
            'requester_hospital',
            getattr(self.instance, 'requester_hospital', None)
        )

        receiver = data.get(
            'receiving_hospital',
            getattr(self.instance, 'receiving_hospital', None)
        )

        if requester and receiver and requester == receiver:
            raise serializers.ValidationError(
                'A hospital cannot request resources from itself.'
            )

        return data


# ==========================================
# AMBULANCE LIVE GPS LOCATION SERIALIZER
# ==========================================

class AmbulanceLocationSerializer(serializers.ModelSerializer):

    ambulance_crew_name = serializers.CharField(
        source='ambulance_crew.username',
        read_only=True
    )

    referral_patient_name = serializers.CharField(
        source='referral.patient_name',
        read_only=True,
        allow_null=True
    )

    class Meta:
        model = AmbulanceLocation

        fields = [
            'id',
            'ambulance_crew',
            'ambulance_crew_name',
            'referral',
            'referral_patient_name',
            'latitude',
            'longitude',
            'accuracy',
            'speed',
            'heading',
            'is_tracking',
            'updated_at',
            'created_at',
        ]

        read_only_fields = [
            'id',
            'ambulance_crew',
            'updated_at',
            'created_at',
        ]

    def validate_latitude(self, value):

        if not -90 <= value <= 90:
            raise serializers.ValidationError(
                'Latitude must be between -90 and 90.'
            )

        return value

    def validate_longitude(self, value):

        if not -180 <= value <= 180:
            raise serializers.ValidationError(
                'Longitude must be between -180 and 180.'
            )

        return value

    def validate_accuracy(self, value):

        if value is not None and value < 0:
            raise serializers.ValidationError(
                'GPS accuracy cannot be negative.'
            )

        return value

    def validate_speed(self, value):

        if value is not None and value < 0:
            raise serializers.ValidationError(
                'Speed cannot be negative.'
            )

        return value

    def validate_heading(self, value):

        if value is not None and not 0 <= value <= 360:
            raise serializers.ValidationError(
                'Heading must be between 0 and 360 degrees.'
            )

        return value


# ==========================================
# AMBULANCE ASSIGNMENT SERIALIZER
# ==========================================

class AmbulanceAssignmentSerializer(serializers.ModelSerializer):

    ambulance_crew_name = serializers.CharField(
        source='ambulance_crew.username',
        read_only=True
    )

    referral_patient_name = serializers.CharField(
        source='referral.patient_name',
        read_only=True
    )

    assigned_by_name = serializers.CharField(
        source='assigned_by.username',
        read_only=True,
        allow_null=True
    )

    patient_phone = serializers.CharField(
        source='referral.phone',
        read_only=True
    )

    receiving_hospital_name = serializers.CharField(
        source='referral.receiving_hospital.name',
        read_only=True,
        allow_null=True
    )

    class Meta:
        model = AmbulanceAssignment

        fields = [
            'id',
            'referral',
            'referral_patient_name',
            'patient_phone',
            'receiving_hospital_name',
            'ambulance_crew',
            'ambulance_crew_name',
            'assigned_by',
            'assigned_by_name',
            'status',
            'assigned_at',
            'updated_at',
            'completed_at',
            'notes',
        ]

        read_only_fields = [
            'id',
            'assigned_by',
            'status',
            'assigned_at',
            'updated_at',
            'completed_at',
        ]

    def validate_ambulance_crew(self, value):

        try:
            profile = value.profile

        except UserProfile.DoesNotExist:
            raise serializers.ValidationError(
                'This user does not have an assigned profile.'
            )

        if profile.role != 'Ambulance Crew':
            raise serializers.ValidationError(
                'Selected user is not an Ambulance Crew member.'
            )

        if not value.is_active:
            raise serializers.ValidationError(
                'This ambulance crew account is inactive.'
            )

        return value

    def validate_referral(self, value):

        if value.status in ['Completed', 'Cancelled', 'Declined']:
            raise serializers.ValidationError(
                'Cannot assign an ambulance to this referral.'
            )

        return value
