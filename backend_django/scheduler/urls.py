from django.urls import path
from .views import RegisterView, LoginView, TeamMembersView

urlpatterns = [
    path('register/', RegisterView.as_view(), name='register'),
    path('login/', LoginView.as_view(), name='login'),
    path('team/', TeamMembersView.as_view(), name='team-members'),
]
