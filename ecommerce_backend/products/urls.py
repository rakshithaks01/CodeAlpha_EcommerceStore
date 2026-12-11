from django.urls import path
from . import views

urlpatterns = [
    path('products/', views.product_list, name='product_list'),

    path('cart/add/', views.add_to_cart, name='add_to_cart'),

    path('cart/', views.view_cart, name='view_cart'),

    path(
        'cart/remove/<int:item_id>/',
        views.remove_from_cart,
        name='remove_from_cart'
    ),

    path('order/place/', views.place_order, name='place_order'),

    path('orders/', views.order_history, name='order_history'),

    path('register/', views.register_user, name='register'),

    path('login/', views.user_login, name='login'),

    path('logout/', views.user_logout, name='logout'),

    path('check-login/', views.check_login, name='check_login'),
]