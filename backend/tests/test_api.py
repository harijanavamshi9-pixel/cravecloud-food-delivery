import os
import sys
import tempfile

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from config.settings import Config
from services.dynamodb_service import LocalDynamoDBStore, db
from services.seed_data import seed_initial_data


@pytest.fixture
def client():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test_db.json")
        db.store = LocalDynamoDBStore(db_path, Config.TABLES)
        db.init_tables()
        seed_initial_data()

        from app import create_app

        app = create_app({"TESTING": True, "UPLOAD_FOLDER": os.path.join(tmpdir, "uploads")})
        with app.test_client() as test_client:
            yield test_client


def _login(client, email, password):
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return resp.get_json()["token"]


def test_health_and_seed_data(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.get_json()["status"] == "ok"

    rests = client.get("/api/restaurants")
    assert rests.status_code == 200
    assert rests.get_json()["count"] >= 6


def test_registration_and_rbac(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Test Foodie",
            "email": "foodie@example.com",
            "password": "Password123",
            "role": "customer",
        },
    )
    assert reg.status_code == 201
    token = reg.get_json()["token"]

    # Customer cannot access restaurant owner analytics
    forbidden = client.get(
        "/api/restaurants/owner/analytics",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert forbidden.status_code == 403


def test_full_order_lifecycle(client):
    cust_token = _login(client, "customer@cravecloud.com", "Customer@123")
    owner_token = _login(client, "owner@spicegarden.com", "Owner@123")
    partner_token = _login(client, "partner@cravecloud.com", "Partner@123")

    # 1. Clear cart & add food item from Spice Garden (rest_01 -> food_01)
    client.delete("/api/cart", headers={"Authorization": f"Bearer {cust_token}"})
    add_res = client.post(
        "/api/cart/items",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"food_id": "food_01", "quantity": 2},
    )
    assert add_res.status_code == 200
    assert add_res.get_json()["bill"]["subtotal"] == 698.0

    # 2. Apply coupon FEAST20
    coupon_res = client.post(
        "/api/cart/coupon",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"coupon_code": "FEAST20"},
    )
    assert coupon_res.status_code == 200
    assert coupon_res.get_json()["bill"]["discount_amount"] == 120.0

    # 3. Place order
    order_res = client.post(
        "/api/orders",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={
            "delivery_address": {
                "label": "Home",
                "street": "42, 12th Main Road, Indiranagar",
                "city": "Bengaluru",
                "pincode": "560038",
            },
            "payment_method": "UPI",
            "pay_now": True,
        },
    )
    assert order_res.status_code == 201
    order_id = order_res.get_json()["order"]["order_id"]

    # 4. Owner accepts -> prepares -> marks ready_for_pickup
    for next_status in ("accepted", "preparing", "ready_for_pickup"):
        st_res = client.put(
            f"/api/orders/{order_id}/status",
            headers={"Authorization": f"Bearer {owner_token}"},
            json={"status": next_status},
        )
        assert st_res.status_code == 200
        assert st_res.get_json()["order"]["order_status"] == next_status

    # 5. Delivery partner accepts & delivers
    accept_del = client.post(
        f"/api/delivery/orders/{order_id}/accept",
        headers={"Authorization": f"Bearer {partner_token}"},
    )
    assert accept_del.status_code == 200

    out_res = client.put(
        f"/api/delivery/orders/{order_id}/status",
        headers={"Authorization": f"Bearer {partner_token}"},
        json={"status": "out_for_delivery"},
    )
    assert out_res.status_code == 200
    assert out_res.get_json()["order"]["order_status"] == "out_for_delivery"

    deliv_res = client.put(
        f"/api/delivery/orders/{order_id}/status",
        headers={"Authorization": f"Bearer {partner_token}"},
        json={"status": "delivered"},
    )
    assert deliv_res.status_code == 200
    assert deliv_res.get_json()["order"]["order_status"] == "delivered"

    # 6. Customer leaves review
    rev_res = client.post(
        "/api/reviews",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"order_id": order_id, "rating": 5, "comment": "Amazing butter chicken!"},
    )
    assert rev_res.status_code == 201

    # 7. Notifications recorded for customer
    notif_res = client.get("/api/notifications", headers={"Authorization": f"Bearer {cust_token}"})
    assert notif_res.status_code == 200
    assert len(notif_res.get_json()["notifications"]) >= 5


def test_order_cancellation_rules(client):
    cust_token = _login(client, "customer@cravecloud.com", "Customer@123")
    owner_token = _login(client, "owner@urbanburger.com", "Owner@123")

    # ord_sample_03 is placed at Urban Burger Co. (rest_02) -> allowed to cancel
    cancel_ok = client.post(
        "/api/orders/ord_sample_03/cancel",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"reason": "Ordered by mistake"},
    )
    assert cancel_ok.status_code == 200
    assert cancel_ok.get_json()["order"]["order_status"] == "cancelled"
    assert cancel_ok.get_json()["order"]["payment_status"] == "refunded"

    # ord_sample_02 is ready_for_pickup -> cancellation must be rejected
    cancel_fail = client.post(
        "/api/orders/ord_sample_02/cancel",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"reason": "Too late"},
    )
    assert cancel_fail.status_code == 400
    assert owner_token  # keeps linter happy


def test_owner_menu_crud_analytics_and_filters(client):
    owner_token = _login(client, "owner@spicegarden.com", "Owner@123")
    cust_token = _login(client, "customer@cravecloud.com", "Customer@123")

    # 1. Owner creates a new dish
    create_res = client.post(
        "/api/foods",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={
            "restaurant_id": "rest_01",
            "name": "Kashmiri Pulao",
            "description": "Saffron rice with dry fruits",
            "category": "Biryani",
            "price": 279,
            "is_veg": True,
        },
    )
    assert create_res.status_code == 201
    food_id = create_res.get_json()["food"]["food_id"]

    # 2. Owner updates price & availability
    upd_res = client.put(
        f"/api/foods/{food_id}",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"price": 299, "is_available": False},
    )
    assert upd_res.status_code == 200
    assert upd_res.get_json()["food"]["price"] == 299.0
    assert upd_res.get_json()["food"]["is_available"] is False

    # 3. Analytics endpoint returns revenue & top items
    ana_res = client.get(
        "/api/restaurants/owner/analytics?restaurant_id=rest_01",
        headers={"Authorization": f"Bearer {owner_token}"},
    )
    assert ana_res.status_code == 200
    assert "summary" in ana_res.get_json()

    # 4. Owner deletes the test dish
    del_res = client.delete(
        f"/api/foods/{food_id}",
        headers={"Authorization": f"Bearer {owner_token}"},
    )
    assert del_res.status_code == 200

    # 5. Customer search & veg filter
    search_res = client.get("/api/restaurants?q=biryani&is_veg=true")
    assert search_res.status_code == 200
    assert search_res.get_json()["count"] >= 1

    # 6. Cart restaurant conflict detection (rest_01 vs rest_02)
    client.delete("/api/cart", headers={"Authorization": f"Bearer {cust_token}"})
    r1 = client.post(
        "/api/cart/items",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"food_id": "food_01", "quantity": 1},
    )
    assert r1.status_code == 200
    r_conflict = client.post(
        "/api/cart/items",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"food_id": "food_06", "quantity": 1},
    )
    assert r_conflict.status_code == 409
    r_replace = client.post(
        "/api/cart/items",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"food_id": "food_06", "quantity": 1, "replace_cart": True},
    )
    assert r_replace.status_code == 200
    assert r_replace.get_json()["restaurant_id"] == "rest_02"


def test_upi_payment_details_and_live_tracking_simulation(client):
    cust_token = _login(client, "customer@cravecloud.com", "Customer@123")
    client.delete("/api/cart", headers={"Authorization": f"Bearer {cust_token}"})
    client.post(
        "/api/cart/items",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"food_id": "food_01", "quantity": 1},
    )

    # Invalid UPI ID rejected
    bad_upi = client.post(
        "/api/orders",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={
            "delivery_address": {"street": "12th Main", "city": "Bengaluru", "pincode": "560038"},
            "payment_method": "UPI",
            "payment_details": {"upi_id": "invalid-upi"},
            "pay_now": True,
        },
    )
    assert bad_upi.status_code == 400

    # Valid UPI order accepted & stored
    ok_upi = client.post(
        "/api/orders",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={
            "delivery_address": {"street": "12th Main", "city": "Bengaluru", "pincode": "560038"},
            "payment_method": "UPI",
            "payment_details": {"upi_app": "Google Pay", "upi_id": "demo@okaxis"},
            "pay_now": True,
        },
    )
    assert ok_upi.status_code == 201
    order = ok_upi.get_json()["order"]
    assert order["payment_details"]["upi_id"] == "demo@okaxis"
    assert order["payment_status"] == "paid"

    # Simulate all 5 tracking transitions through delivered
    expected_statuses = ["accepted", "preparing", "ready_for_pickup", "out_for_delivery", "delivered"]
    for exp in expected_statuses:
        sim = client.post(
            f"/api/orders/{order['order_id']}/simulate-next",
            headers={"Authorization": f"Bearer {cust_token}"},
        )
        assert sim.status_code == 200
        assert sim.get_json()["order"]["order_status"] == exp

