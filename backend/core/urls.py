

from django.urls import path

from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .serializers import CustomTokenObtainPairSerializer

from .views import (
    health_check,
    register_user,
    user_profile,

    # Temporary Setup APIs
    assign_doctor_hospital_setup,
    create_dghs_admin_setup,

    # Hospitals
    hospital_list_create,
    hospital_detail,

    # Referrals
    referral_list_create,
    referral_detail,
    patient_track_referral,
    hospital_matching,

    # Notifications
    notification_list,
    notification_mark_read,

    # Resources
    resource_list_create,
    resource_detail,
    resource_request_list_create,
    resource_request_detail,

    # Ambulance GPS & Crew
    ambulance_location,
    ambulance_locations,
    ambulance_availability,
    ambulance_crew_list,
    ambulance_crew_approval,

    # Ambulance Assignments
    ambulance_assignment_list_create,
    ambulance_assignment_detail,

    # Ambulance Requests
    ambulance_request_list_create,
    ambulance_request_detail,
)


class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


urlpatterns = [

    # =================================================
    # HEALTH & AUTHENTICATION
    # =================================================

    path('health/', health_check, name='health_check'),

    path('register/', register_user, name='register_user'),

    path('login/', CustomTokenObtainPairView.as_view(), name='login'),

    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),

    path('profile/', user_profile, name='user_profile'),


    # =================================================
    # TEMPORARY SETUP APIs
    # =================================================

    path(
        'setup/assign-doctor-hospital/',
        assign_doctor_hospital_setup,
        name='assign_doctor_hospital_setup'
    ),

    path(
        'setup/create-dghs-admin/',
        create_dghs_admin_setup,
        name='create_dghs_admin_setup'
    ),


    # =================================================
    # HOSPITALS
    # =================================================

    path('hospitals/', hospital_list_create, name='hospital_list_create'),

    path('hospitals/<int:pk>/', hospital_detail, name='hospital_detail'),


    # =================================================
    # REFERRALS
    # =================================================

    path('referrals/', referral_list_create, name='referral_list_create'),

    path('referrals/<int:pk>/', referral_detail, name='referral_detail'),

    path(
        'patient/track/<str:phone>/',
        patient_track_referral,
        name='patient_track_referral'
    ),

    path(
        'hospital-matching/',
        hospital_matching,
        name='hospital_matching'
    ),


    # =================================================
    # NOTIFICATIONS
    # =================================================

    path('notifications/', notification_list, name='notification_list'),

    path(
        'notifications/<int:pk>/read/',
        notification_mark_read,
        name='notification_mark_read'
    ),


    # =================================================
    # HOSPITAL RESOURCES
    # =================================================

    path('resources/', resource_list_create, name='resource_list_create'),

    path('resources/<int:pk>/', resource_detail, name='resource_detail'),


    # =================================================
    # RESOURCE REQUESTS
    # =================================================

    path(
        'resource-requests/',
        resource_request_list_create,
        name='resource_request_list_create'
    ),

    path(
        'resource-requests/<int:pk>/',
        resource_request_detail,
        name='resource_request_detail'
    ),


    # =================================================
    # AMBULANCE GPS & AVAILABILITY
    # =================================================

    path(
        'ambulance/location/',
        ambulance_location,
        name='ambulance_location'
    ),

    path(
        'ambulance/locations/',
        ambulance_locations,
        name='ambulance_locations'
    ),

    path(
        'ambulance/availability/',
        ambulance_availability,
        name='ambulance_availability'
    ),


    # =================================================
    # AMBULANCE CREW
    # =================================================

    path(
        'ambulance/crew/',
        ambulance_crew_list,
        name='ambulance_crew_list'
    ),

    path(
        'ambulance/crew/<int:pk>/approval/',
        ambulance_crew_approval,
        name='ambulance_crew_approval'
    ),


    # =================================================
    # AMBULANCE ASSIGNMENTS
    # =================================================

    path(
        'ambulance/assignments/',
        ambulance_assignment_list_create,
        name='ambulance_assignment_list_create'
    ),

    path(
        'ambulance/assignments/<int:pk>/',
        ambulance_assignment_detail,
        name='ambulance_assignment_detail'
    ),


    # =================================================
    # AMBULANCE TRANSFER REQUESTS
    # =================================================

    path(
        'ambulance/requests/',
        ambulance_request_list_create,
        name='ambulance_request_list_create'
    ),

    path(
        'ambulance/requests/<int:pk>/',
        ambulance_request_detail,
        name='ambulance_request_detail'
    ),

]

