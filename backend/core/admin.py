from django.contrib import admin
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


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "role",
        "phone",
        "ambulance_vehicle_number",
    )
    search_fields = ("user__username", "user__email", "phone")
    list_filter = ("role",)


@admin.register(Hospital)
class HospitalAdmin(admin.ModelAdmin):
    list_display = ("name", "location")
    search_fields = ("name", "location")


admin.site.register(Referral)
admin.site.register(Notification)
admin.site.register(HospitalResource)
admin.site.register(HospitalResourceRequest)
admin.site.register(AmbulanceLocation)
admin.site.register(AmbulanceAssignment)