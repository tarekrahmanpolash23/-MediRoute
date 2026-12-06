
from django.db import models
from django.contrib.auth.models import User


# ==========================================
# USER PROFILE MODEL
# ==========================================

class UserProfile(models.Model):

    ROLE_CHOICES = [
        ('Doctor', 'Doctor'),
        ('Hospital Staff', 'Hospital Staff'),
        ('Ambulance Crew', 'Ambulance Crew'),
        ('Patient / Attendant', 'Patient / Attendant'),
        ('DGHS Admin', 'DGHS Admin'),
    ]

    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='profile'
    )

    role = models.CharField(max_length=50, choices=ROLE_CHOICES)

    hospital = models.ForeignKey(
        'Hospital',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='staff_profiles'
    )

    phone = models.CharField(max_length=20, blank=True)
    ambulance_vehicle_number = models.CharField(max_length=30, blank=True)

    is_available = models.BooleanField(default=True)
    is_approved = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'{self.user.username} - {self.role}'


# ==========================================
# HOSPITAL MODEL
# ==========================================

class Hospital(models.Model):

    name = models.CharField(max_length=200)
    location = models.CharField(max_length=255)
    phone = models.CharField(max_length=20)

    specialties = models.JSONField(default=list, blank=True)

    total_beds = models.PositiveIntegerField(default=0)
    available_beds = models.PositiveIntegerField(default=0)

    icu_beds = models.PositiveIntegerField(default=0)
    available_icu_beds = models.PositiveIntegerField(default=0)

    has_emergency = models.BooleanField(default=True)
    has_blood_bank = models.BooleanField(default=False)
    has_ambulance = models.BooleanField(default=False)

    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


# ==========================================
# REFERRAL MODEL
# ==========================================

class Referral(models.Model):

    GENDER_CHOICES = [
        ('Male', 'Male'),
        ('Female', 'Female'),
        ('Other', 'Other'),
    ]

    PRIORITY_CHOICES = [
        ('Low', 'Low'),
        ('Medium', 'Medium'),
        ('High', 'High'),
        ('Critical', 'Critical'),
    ]

    STATUS_CHOICES = [
        ('Pending', 'Pending'),
        ('Accepted', 'Accepted'),
        ('Declined', 'Declined'),
        ('Ambulance Assigned', 'Ambulance Assigned'),
        ('Picked Up', 'Picked Up'),
        ('In Transit', 'In Transit'),
        ('Completed', 'Completed'),
        ('Cancelled', 'Cancelled'),
    ]

    patient_name = models.CharField(max_length=200)
    age = models.PositiveIntegerField()
    gender = models.CharField(max_length=10, choices=GENDER_CHOICES)
    phone = models.CharField(max_length=20)

    diagnosis = models.TextField()
    specialty = models.CharField(max_length=100)

    requires_icu = models.BooleanField(default=False)

    priority = models.CharField(
        max_length=20,
        choices=PRIORITY_CHOICES,
        default='Medium'
    )

    referring_hospital = models.ForeignKey(
        Hospital,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='outgoing_referrals'
    )

    receiving_hospital = models.ForeignKey(
        Hospital,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='incoming_referrals'
    )

    created_by = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='created_referrals'
    )

    status = models.CharField(
        max_length=30,
        choices=STATUS_CHOICES,
        default='Pending'
    )

    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'{self.patient_name} - {self.status}'


# ==========================================
# NOTIFICATION MODEL
# ==========================================

class Notification(models.Model):

    NOTIFICATION_TYPES = [
        ('Referral', 'Referral'),
        ('Hospital', 'Hospital'),
        ('Ambulance', 'Ambulance'),
        ('System', 'System'),
        ('Emergency', 'Emergency'),
    ]

    recipient = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='notifications'
    )

    referral = models.ForeignKey(
        Referral,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='notifications'
    )

    title = models.CharField(max_length=200)
    message = models.TextField()

    notification_type = models.CharField(
        max_length=30,
        choices=NOTIFICATION_TYPES,
        default='System'
    )

    is_read = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'{self.title} - {self.recipient.username}'


# ==========================================
# HOSPITAL RESOURCE MODEL
# ==========================================

class HospitalResource(models.Model):

    RESOURCE_TYPES = [
        ('Blood', 'Blood'),
        ('Specialist', 'Specialist'),
        ('Equipment', 'Equipment'),
        ('Oxygen', 'Oxygen'),
    ]

    hospital = models.ForeignKey(
        Hospital,
        on_delete=models.CASCADE,
        related_name='resources'
    )

    resource_type = models.CharField(
        max_length=30,
        choices=RESOURCE_TYPES
    )

    resource_name = models.CharField(max_length=150)

    available_quantity = models.PositiveIntegerField(default=0)
    total_quantity = models.PositiveIntegerField(default=0)

    unit = models.CharField(max_length=50, default='Units')

    is_available = models.BooleanField(default=True)

    notes = models.TextField(blank=True)

    updated_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='updated_hospital_resources'
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'{self.hospital.name} - {self.resource_name}'


# ==========================================
# HOSPITAL RESOURCE REQUEST MODEL
# ==========================================

class HospitalResourceRequest(models.Model):

    STATUS_CHOICES = [
        ('Pending', 'Pending'),
        ('Accepted', 'Accepted'),
        ('Rejected', 'Rejected'),
        ('In Transit', 'In Transit'),
        ('Completed', 'Completed'),
        ('Cancelled', 'Cancelled'),
    ]

    requester_hospital = models.ForeignKey(
        Hospital,
        on_delete=models.CASCADE,
        related_name='sent_resource_requests'
    )

    receiving_hospital = models.ForeignKey(
        Hospital,
        on_delete=models.CASCADE,
        related_name='received_resource_requests'
    )

    resource_type = models.CharField(
        max_length=30,
        choices=HospitalResource.RESOURCE_TYPES
    )

    resource_name = models.CharField(max_length=150)
    requested_quantity = models.PositiveIntegerField()

    unit = models.CharField(max_length=50, default='Units')
    reason = models.TextField()

    status = models.CharField(
        max_length=30,
        choices=STATUS_CHOICES,
        default='Pending'
    )

    requested_by = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='sent_resource_requests'
    )

    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_resource_requests'
    )

    response_notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return (
            f'{self.requester_hospital.name} -> '
            f'{self.receiving_hospital.name} | '
            f'{self.resource_name} | {self.status}'
        )


# ==========================================
# AMBULANCE LIVE GPS LOCATION MODEL
# ==========================================

class AmbulanceLocation(models.Model):

    ambulance_crew = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='ambulance_location'
    )

    referral = models.ForeignKey(
        Referral,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='ambulance_locations'
    )

    latitude = models.FloatField()
    longitude = models.FloatField()

    accuracy = models.FloatField(null=True, blank=True)
    speed = models.FloatField(null=True, blank=True)
    heading = models.FloatField(null=True, blank=True)

    is_tracking = models.BooleanField(default=False)

    updated_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return (
            f'{self.ambulance_crew.username} - '
            f'{self.latitude}, {self.longitude}'
        )


# ==========================================
# AMBULANCE ASSIGNMENT MODEL
# ==========================================

class AmbulanceAssignment(models.Model):

    STATUS_CHOICES = [
        ('Assigned', 'Assigned'),
        ('Accepted', 'Accepted'),
        ('Picked Up', 'Picked Up'),
        ('In Transit', 'In Transit'),
        ('Completed', 'Completed'),
        ('Cancelled', 'Cancelled'),
    ]

    referral = models.ForeignKey(
        Referral,
        on_delete=models.CASCADE,
        related_name='ambulance_assignments'
    )

    ambulance_crew = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='ambulance_assignments'
    )

    assigned_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_ambulance_assignments'
    )

    status = models.CharField(
        max_length=30,
        choices=STATUS_CHOICES,
        default='Assigned'
    )

    assigned_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    completed_at = models.DateTimeField(null=True, blank=True)

    notes = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['ambulance_crew'],
                condition=models.Q(
                    status__in=[
                        'Assigned',
                        'Accepted',
                        'Picked Up',
                        'In Transit',
                    ]
                ),
                name='unique_active_ambulance_assignment'
            ),
            models.UniqueConstraint(
                fields=['referral'],
                condition=models.Q(
                    status__in=[
                        'Assigned',
                        'Accepted',
                        'Picked Up',
                        'In Transit',
                    ]
                ),
                name='unique_active_referral_assignment'
            ),
        ]

    def __str__(self):
        return (
            f'{self.referral.patient_name} - '
            f'{self.ambulance_crew.username} - '
            f'{self.status}'
        )


# ==========================================
# AMBULANCE REQUEST MODEL
# ==========================================

class AmbulanceRequest(models.Model):

    STATUS_CHOICES = [
        ('Pending', 'Pending'),
        ('Accepted', 'Accepted'),
        ('Rejected', 'Rejected'),
        ('Expired', 'Expired'),
        ('Cancelled', 'Cancelled'),
    ]

    referral = models.ForeignKey(
        Referral,
        on_delete=models.CASCADE,
        related_name='ambulance_requests'
    )

    ambulance_crew = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='ambulance_requests'
    )

    requested_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_ambulance_requests'
    )

    assignment = models.OneToOneField(
        AmbulanceAssignment,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='request'
    )

    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default='Pending'
    )

    created_at = models.DateTimeField(auto_now_add=True)

    responded_at = models.DateTimeField(
        null=True,
        blank=True
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['referral', 'ambulance_crew'],
                condition=models.Q(status='Pending'),
                name='unique_pending_ambulance_request_per_crew_referral'
            )
        ]

    def __str__(self):
        return (
            f'{self.referral} - '
            f'{self.ambulance_crew.username} ({self.status})'
        )
