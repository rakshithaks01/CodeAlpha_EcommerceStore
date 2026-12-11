import json
from decimal import Decimal

from django.http import JsonResponse
from django.db import transaction
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.views.decorators.csrf import ensure_csrf_cookie

from .models import Product, CartItem, Order, OrderItem


# DISPLAY PRODUCTS
@ensure_csrf_cookie
def product_list(request):
    products = Product.objects.all()
    data = []

    for product in products:
        data.append({
            "id": product.id,
            "name": product.name,
            "description": product.description,
            "price": float(product.price),
            "image": product.image.url if product.image else "",
            "stock": product.stock
        })

    return JsonResponse(data, safe=False)


# ADD PRODUCT TO CART
def add_to_cart(request):

    if request.method != "POST":
        return JsonResponse(
            {"error": "POST method required"}, status=405
        )

    try:
        data = json.loads(request.body.decode("utf-8"))

        product_id = data.get("product_id")
        quantity = int(data.get("quantity", 1))

        if not product_id:
            return JsonResponse(
                {"error": "Product ID is missing"},
                status=400
            )

        if quantity < 1:
            return JsonResponse(
                {"error": "Invalid quantity"}, status=400
            )

        product = Product.objects.get(id=product_id)

        session_key = request.session.session_key

        if not session_key:
            request.session.create()
            session_key = request.session.session_key

        cart_item, created = CartItem.objects.get_or_create(
            session_key=session_key,
            product=product,
            defaults={"quantity": quantity}
        )

        if not created:
            cart_item.quantity += quantity

        if cart_item.quantity > product.stock:
            return JsonResponse(
                {"error": "Not enough stock available"},
                status=400
            )

        cart_item.save()

        return JsonResponse({
            "message": "Product added to cart successfully!"
        })

    except Product.DoesNotExist:
        return JsonResponse(
            {"error": "Product not found"}, status=404
        )

    except (ValueError, json.JSONDecodeError):
        return JsonResponse(
            {"error": "Invalid request data"}, status=400
        )


# DISPLAY CART
def view_cart(request):

    session_key = request.session.session_key

    if not session_key:
        return JsonResponse({"items": [], "total": 0})

    cart_items = CartItem.objects.filter(
        session_key=session_key
    ).select_related("product")

    items = []
    total = 0

    for item in cart_items:
        subtotal = float(item.product.price) * item.quantity
        total += subtotal

        items.append({
            "id": item.id,
            "product_id": item.product.id,
            "name": item.product.name,
            "price": float(item.product.price),
            "quantity": item.quantity,
            "subtotal": subtotal
        })

    return JsonResponse({
        "items": items,
        "total": total
    })


# REMOVE PRODUCT FROM CART
def remove_from_cart(request, item_id):

    if request.method != "POST":
        return JsonResponse(
            {"error": "POST method required"}, status=405
        )

    session_key = request.session.session_key

    if not session_key:
        return JsonResponse(
            {"error": "Cart not found"}, status=404
        )

    deleted, _ = CartItem.objects.filter(
        id=item_id,
        session_key=session_key
    ).delete()

    if deleted:
        return JsonResponse({
            "message": "Product removed from cart"
        })

    return JsonResponse(
        {"error": "Cart item not found"}, status=404
    )


# PLACE ORDER
@transaction.atomic
def place_order(request):

    if request.method != "POST":
        return JsonResponse(
            {"error": "POST method required"}, status=405
        )

    try:
        data = json.loads(request.body.decode("utf-8"))

        customer_name = data.get("customer_name", "").strip()
        address = data.get("address", "").strip()
        phone = data.get("phone", "").strip()
        payment_method = data.get("payment_method", "").strip()

        if not all([
            customer_name, address, phone, payment_method
        ]):
            return JsonResponse(
                {"error": "Please fill all checkout details"},
                status=400
            )

        session_key = request.session.session_key

        if not session_key:
            return JsonResponse(
                {"error": "Your cart is empty"}, status=400
            )

        cart_items = CartItem.objects.filter(
            session_key=session_key
        ).select_related("product")

        if not cart_items.exists():
            return JsonResponse(
                {"error": "Your cart is empty"}, status=400
            )

        total = Decimal("0.00")

        for item in cart_items:
            if item.quantity > item.product.stock:
                return JsonResponse(
                    {
                        "error": (
                            f"Not enough stock for "
                            f"{item.product.name}"
                        )
                    },
                    status=400
                )

            total += item.product.price * item.quantity

        order = Order.objects.create(
            session_key=session_key,
            customer_name=customer_name,
            address=address,
            phone=phone,
            payment_method=payment_method,
            total=total
        )

        for item in cart_items:
            OrderItem.objects.create(
                order=order,
                product=item.product,
                quantity=item.quantity,
                price=item.product.price
            )

            item.product.stock -= item.quantity
            item.product.save()

        cart_items.delete()

        return JsonResponse({
            "message": "Order placed successfully!",
            "order_id": order.id,
            "total": float(total)
        })

    except (ValueError, json.JSONDecodeError):
        return JsonResponse(
            {"error": "Invalid request data"}, status=400
        )


# VIEW ORDER HISTORY
def order_history(request):

    session_key = request.session.session_key

    if not session_key:
        return JsonResponse({"orders": []})

    orders = Order.objects.filter(
        session_key=session_key
    ).order_by("-created_at")

    order_list = []

    for order in orders:
        items = []

        for item in order.items.all():
            items.append({
                "product_name": item.product.name,
                "quantity": item.quantity,
                "price": float(item.price)
            })

        order_list.append({
            "order_id": order.id,
            "customer_name": order.customer_name,
            "address": order.address,
            "phone": order.phone,
            "payment_method": order.payment_method,
            "total": float(order.total),
            "date": order.created_at.strftime("%d-%m-%Y %H:%M"),
            "items": items
        })

    return JsonResponse({"orders": order_list})


# USER REGISTRATION
def register_user(request):

    if request.method != "POST":
        return JsonResponse(
            {"error": "POST method required"}, status=405
        )

    try:
        data = json.loads(request.body.decode("utf-8"))

        name = data.get("name", "").strip()
        email = data.get("email", "").strip().lower()
        password = data.get("password", "")

        if not name or not email or not password:
            return JsonResponse(
                {"error": "Please fill all fields"},
                status=400
            )

        if len(password) < 8:
            return JsonResponse(
                {
                    "error": "Password must contain at least 8 characters"
                },
                status=400
            )

        if User.objects.filter(username=email).exists():
            return JsonResponse(
                {"error": "Email already registered"},
                status=400
            )

        User.objects.create_user(
            username=email,
            email=email,
            password=password,
            first_name=name
        )

        return JsonResponse({
            "message": "Registration successful! Please login."
        })

    except (ValueError, json.JSONDecodeError):
        return JsonResponse(
            {"error": "Invalid request data"}, status=400
        )


# USER LOGIN
def user_login(request):

    if request.method != "POST":
        return JsonResponse(
            {"error": "POST method required"}, status=405
        )

    try:
        data = json.loads(request.body.decode("utf-8"))

        email = data.get("email", "").strip().lower()
        password = data.get("password", "")

        if not email or not password:
            return JsonResponse(
                {"error": "Please enter email and password"},
                status=400
            )

        user = authenticate(
            request,
            username=email,
            password=password
        )

        if user is None:
            return JsonResponse(
                {"error": "Invalid email or password"},
                status=400
            )

        login(request, user)

        return JsonResponse({
            "message": "Login successful!",
            "name": user.first_name
        })

    except (ValueError, json.JSONDecodeError):
        return JsonResponse(
            {"error": "Invalid request data"}, status=400
        )


# USER LOGOUT
def user_logout(request):

    if request.method != "POST":
        return JsonResponse(
            {"error": "POST method required"}, status=405
        )

    logout(request)

    return JsonResponse({
        "message": "Logout successful!"
    })


# CHECK LOGIN STATUS
def check_login(request):

    if request.user.is_authenticated:
        return JsonResponse({
            "logged_in": True,
            "name": request.user.first_name,
            "email": request.user.email
        })

    return JsonResponse({
        "logged_in": False
    })