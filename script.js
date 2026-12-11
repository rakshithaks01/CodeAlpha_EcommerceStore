// ======================================
// GET DJANGO CSRF TOKEN
// ======================================

function getCookie(name) {
    let cookieValue = null;

    if (document.cookie && document.cookie !== "") {
        const cookies = document.cookie.split(";");

        for (let cookie of cookies) {
            cookie = cookie.trim();

            if (cookie.startsWith(name + "=")) {
                cookieValue = decodeURIComponent(
                    cookie.substring(name.length + 1)
                );
                break;
            }
        }
    }

    return cookieValue;
}


// ======================================
// SHOPPING CART
// ======================================

let cart = JSON.parse(localStorage.getItem("cart")) || [];
let total = 0;


// ======================================
// LOAD PRODUCTS FROM DJANGO
// ======================================

async function loadProducts() {

    const container = document.getElementById("products-container");

    try {
        const response = await fetch(
            "http://127.0.0.1:8000/api/products/",
            { credentials: "include" }
        );

        if (!response.ok) {
            throw new Error("Could not load products");
        }

        const products = await response.json();

        container.innerHTML = "";

        products.forEach(function(product) {

            const card = document.createElement("div");
            card.className = "product product-card";

            // PRODUCT IMAGE
            const image = document.createElement("img");

            if (product.image) {
                image.src = product.image.startsWith("http")
                    ? product.image
                    : "http://127.0.0.1:8000" + product.image;
            } else {
                image.src = "https://placehold.co/200x150?text=No+Image";
            }

            image.alt = product.name;
            image.style.width = "200px";
            image.style.height = "150px";
            image.style.objectFit = "contain";

            // PRODUCT NAME
            const heading = document.createElement("h3");
            heading.innerText = product.name;

            // DESCRIPTION
            const description = document.createElement("p");
            description.innerText = product.description;

            // PRICE
            const price = document.createElement("p");
            price.innerText = "Price: ₹" + product.price;

            // STOCK
            const stock = document.createElement("p");
            stock.innerText = "Stock: " + product.stock;

            // QUANTITY
            const quantity = document.createElement("input");
            quantity.type = "number";
            quantity.value = 1;
            quantity.min = 1;
            quantity.max = product.stock;

            // ADD TO CART
            const addButton = document.createElement("button");
            addButton.innerText = "Add to Cart";
            addButton.disabled = product.stock <= 0;

            addButton.onclick = async function() {

                const quantityValue = parseInt(quantity.value);

                if (isNaN(quantityValue) || quantityValue < 1) {
                    alert("Please enter a valid quantity!");
                    return;
                }

                if (quantityValue > product.stock) {
                    alert("Not enough stock available!");
                    return;
                }

                const csrfToken = getCookie("csrftoken");

                if (!csrfToken) {
                    alert("CSRF token missing. Refresh website.");
                    return;
                }

                addButton.disabled = true;

                try {
                    const response = await fetch(
                        "http://127.0.0.1:8000/api/cart/add/",
                        {
                            method: "POST",
                            credentials: "include",
                            headers: {
                                "Content-Type": "application/json",
                                "X-CSRFToken": csrfToken
                            },
                            body: JSON.stringify({
                                product_id: product.id,
                                quantity: quantityValue
                            })
                        }
                    );

                    const result = await response.json();

                    if (!response.ok) {
                        throw new Error(
                            result.error || "Unable to add product"
                        );
                    }

                    alert(result.message);
                    await displayCart();

                } catch (error) {
                    alert(error.message);
                    console.error(error);

                } finally {
                    addButton.disabled = product.stock <= 0;
                }
            };


            // VIEW DETAILS
            const detailsButton = document.createElement("button");
            detailsButton.innerText = "View Details";

            detailsButton.onclick = function() {
                showDetails(
                    product.name,
                    product.description,
                    product.price
                );
            };


            card.appendChild(image);
            card.appendChild(heading);
            card.appendChild(description);
            card.appendChild(price);
            card.appendChild(stock);
            card.appendChild(quantity);
            card.appendChild(addButton);
            card.appendChild(detailsButton);

            container.appendChild(card);
        });

    } catch (error) {
        container.innerText =
            "Unable to load products. Please check your Django server.";

        console.error(error);
    }
}


// ======================================
// DISPLAY CART FROM DJANGO
// ======================================

async function displayCart() {

    const cartItems = document.getElementById("cart-items");

    try {
        const response = await fetch(
            "http://127.0.0.1:8000/api/cart/",
            { credentials: "include" }
        );

        if (!response.ok) {
            throw new Error("Unable to load cart");
        }

        const data = await response.json();

        cartItems.innerHTML = "";
        total = data.total;

        cart = data.items.map(function(item) {
            return {
                id: item.product_id,
                name: item.name,
                price: item.price,
                quantity: item.quantity
            };
        });

        localStorage.setItem("cart", JSON.stringify(cart));

        if (data.items.length === 0) {
            cartItems.innerHTML = "<li>Your cart is empty!</li>";
        }

        data.items.forEach(function(item) {

            const li = document.createElement("li");

            li.innerText =
                item.name + " x " + item.quantity +
                " - ₹" + item.subtotal + " ";

            const removeButton = document.createElement("button");
            removeButton.innerText = "Remove";

            removeButton.onclick = function() {
                removeItem(item.id);
            };

            li.appendChild(removeButton);
            cartItems.appendChild(li);
        });

        document.getElementById("total").innerText = total;

    } catch (error) {
        console.error(error);
        cartItems.innerText = "Unable to load cart.";
    }
}


// ======================================
// REMOVE PRODUCT FROM CART
// ======================================

async function removeItem(itemId) {

    try {
        const csrfToken = getCookie("csrftoken");

        if (!csrfToken) {
            alert("CSRF token missing. Refresh website.");
            return;
        }

        const response = await fetch(
            `http://127.0.0.1:8000/api/cart/remove/${itemId}/`,
            {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRFToken": csrfToken
                }
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || "Unable to remove product"
            );
        }

        alert(data.message);
        await displayCart();

    } catch (error) {
        console.error("Remove error:", error);
        alert(error.message);
    }
}


// ======================================
// SEARCH PRODUCTS
// ======================================

function searchProducts() {

    const input = document.getElementById("search")
        .value.toLowerCase();

    const products = document.getElementsByClassName("product-card");

    for (let i = 0; i < products.length; i++) {

        const name = products[i]
            .getElementsByTagName("h3")[0]
            .innerText.toLowerCase();

        products[i].style.display =
            name.includes(input) ? "flex" : "none";
    }
}


// ======================================
// VIEW PRODUCT DETAILS
// ======================================

function showDetails(name, description, price) {

    const details = document.getElementById("product-details");

    details.innerHTML = `
        <h3>${name}</h3>
        <p>${description}</p>
        <h4>Price: ₹${price}</h4>
    `;

    details.style.display = "block";
    details.style.backgroundColor = "white";
    details.style.padding = "20px";
    details.style.border = "2px solid black";
}


// ======================================
// REGISTER USER WITH DJANGO
// ======================================

async function registerUser() {

    const name = document.getElementById("reg-name").value.trim();
    const email = document.getElementById("reg-email").value.trim();
    const password = document.getElementById("reg-password").value;

    if (!name || !email || !password) {
        alert("Please fill all fields!");
        return;
    }

    if (password.length < 8) {
        alert("Password must contain at least 8 characters!");
        return;
    }

    const csrfToken = getCookie("csrftoken");

    if (!csrfToken) {
        alert("CSRF token missing. Refresh your website.");
        return;
    }

    try {

        const response = await fetch(
            "http://127.0.0.1:8000/api/register/",
            {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRFToken": csrfToken
                },
                body: JSON.stringify({
                    name: name,
                    email: email,
                    password: password
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Registration failed");
        }

        document.getElementById("register-message").innerText =
            result.message;

        document.getElementById("reg-name").value = "";
        document.getElementById("reg-email").value = "";
        document.getElementById("reg-password").value = "";

        alert(result.message);

    } catch (error) {
        alert(error.message);
        console.error(error);
    }
}


// ======================================
// LOGIN USER WITH DJANGO
// ======================================

async function loginUser() {

    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;

    if (!email || !password) {
        alert("Please enter email and password!");
        return;
    }

    const csrfToken = getCookie("csrftoken");

    if (!csrfToken) {
        alert("CSRF token missing. Refresh your website.");
        return;
    }

    try {

        const response = await fetch(
            "http://127.0.0.1:8000/api/login/",
            {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRFToken": csrfToken
                },
                body: JSON.stringify({
                    email: email,
                    password: password
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Login failed");
        }

        document.getElementById("login-message").innerText =
            result.message + " Welcome " + result.name;

        document.getElementById("login-password").value = "";

        alert(result.message);

    } catch (error) {
        alert(error.message);
        console.error(error);
    }
}


// ======================================
// LOGOUT USER WITH DJANGO
// ======================================

async function logoutUser() {

    const csrfToken = getCookie("csrftoken");

    if (!csrfToken) {
        alert("CSRF token missing. Refresh your website.");
        return;
    }

    try {

        const response = await fetch(
            "http://127.0.0.1:8000/api/logout/",
            {
                method: "POST",
                credentials: "include",
                headers: {
                    "X-CSRFToken": csrfToken
                }
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Logout failed");
        }

        document.getElementById("login-message").innerText = "";

        document.getElementById("logout-message").innerText =
            result.message;

        alert(result.message);

    } catch (error) {
        alert(error.message);
        console.error(error);
    }
}


// ======================================
// PLACE ORDER - DJANGO DATABASE
// ======================================

async function placeOrder() {

    const name = document.getElementById("customer-name").value.trim();
    const address = document.getElementById("customer-address").value.trim();
    const phone = document.getElementById("customer-phone").value.trim();
    const payment = document.getElementById("payment-method").value;

    if (!name || !address || !phone || !payment) {
        alert("Please fill all checkout details!");
        return;
    }

    if (cart.length === 0) {
        alert("Your cart is empty!");
        return;
    }

    const csrfToken = getCookie("csrftoken");

    if (!csrfToken) {
        alert("CSRF token missing. Refresh your website.");
        return;
    }

    try {

        const response = await fetch(
            "http://127.0.0.1:8000/api/order/place/",
            {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRFToken": csrfToken
                },
                body: JSON.stringify({
                    customer_name: name,
                    address: address,
                    phone: phone,
                    payment_method: payment
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Order failed");
        }

        document.getElementById("order-message").innerText =
            result.message + " Order ID: " + result.order_id;

        alert(result.message + " Order ID: " + result.order_id);

        document.getElementById("customer-name").value = "";
        document.getElementById("customer-address").value = "";
        document.getElementById("customer-phone").value = "";
        document.getElementById("payment-method").value = "";

        await displayCart();
        await displayOrders();

    } catch (error) {
        console.error("Checkout error:", error);
        alert(error.message);
    }
}


// ======================================
// DISPLAY ORDER HISTORY FROM DJANGO
// ======================================

async function displayOrders() {

    const history = document.getElementById("order-history");

    if (!history) return;

    try {

        const response = await fetch(
            "http://127.0.0.1:8000/api/orders/",
            {
                credentials: "include"
            }
        );

        if (!response.ok) {
            throw new Error("Unable to load order history");
        }

        const data = await response.json();

        history.innerHTML = "";

        if (data.orders.length === 0) {
            history.innerHTML = "<p>No orders placed yet.</p>";
            return;
        }

        data.orders.forEach(function(order) {

            const div = document.createElement("div");

            div.style.border = "1px solid #ccc";
            div.style.padding = "15px";
            div.style.margin = "10px 0";

            const heading = document.createElement("h3");
            heading.innerText = "Order ID: " + order.order_id;

            const customer = document.createElement("p");
            customer.innerText = "Customer: " + order.customer_name;

            const address = document.createElement("p");
            address.innerText = "Address: " + order.address;

            const phone = document.createElement("p");
            phone.innerText = "Phone: " + order.phone;

            const payment = document.createElement("p");
            payment.innerText = "Payment: " + order.payment_method;

            const date = document.createElement("p");
            date.innerText = "Date: " + order.date;

            const totalAmount = document.createElement("h4");
            totalAmount.innerText = "Total: ₹" + order.total;

            const products = document.createElement("p");

            products.innerText = "Products: " +
                order.items.map(function(item) {
                    return item.product_name +
                        " x " + item.quantity;
                }).join(", ");

            div.appendChild(heading);
            div.appendChild(customer);
            div.appendChild(address);
            div.appendChild(phone);
            div.appendChild(payment);
            div.appendChild(date);
            div.appendChild(products);
            div.appendChild(totalAmount);

            history.appendChild(div);
        });

    } catch (error) {
        console.error("Order history error:", error);
        history.innerText = "Unable to load order history.";
    }
}


// ======================================
// INITIAL DISPLAY
// ======================================

loadProducts();
displayCart();
displayOrders();
// CHECK LOGIN STATUS
async function checkLogin() {
    try {
        const response = await fetch(
            "http://127.0.0.1:8000/api/check-login/",
            {
                credentials: "include"
            }
        );

        const data = await response.json();

        if (data.logged_in) {
            console.log("Welcome " + data.name);
        } else {
            console.log("User not logged in");
        }

    } catch (error) {
        console.log("Login check failed:", error);
    }
}

checkLogin();