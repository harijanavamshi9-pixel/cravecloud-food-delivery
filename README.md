# CraveCloud — Next-Gen Online Food Delivery Platform

A full-stack, cloud-ready Online Food Delivery Web Application inspired by Swiggy and Zomato, supporting **Customers**, **Restaurant Owners**, and **Delivery Partners**.

Built with **React.js + Tailwind CSS** on the frontend, **Python Flask + JWT** on the backend, and **AWS EC2, DynamoDB, IAM, and SNS** for cloud deployment and real-time notifications.

---

## Key Features

### 1. Customer Experience
- Registration, JWT login, profile management, and multiple delivery address management.
- Browse restaurants, global search across restaurants and dishes, and filter by cuisine, veg-only, price ceiling, minimum rating, and sorting.
- View restaurant menus, dish details, and verified customer reviews.
- Persistent cart with quantity steppers, restaurant-switch protection, discount coupons (`WELCOME50`, `FEAST20`, `FLAT100`, `FREEDEL`), and server-side calculation of subtotal, discount, delivery fee, and 5% GST.
- Payment method selection (UPI, Card, Net Banking, Cash on Delivery) and live order tracking timeline (`Placed` -> `Accepted` -> `Preparing` -> `Ready for Pickup` -> `Out for Delivery` -> `Delivered`).
- Order cancellation (permitted before preparation begins) with automatic refund status, plus post-delivery ratings & reviews.

### 2. Restaurant Owner Dashboard (Sidebar Console)
- Analytics & Sales KPIs (Revenue, Total Orders, Pending Orders, Rating, Daily Revenue trend, Top Selling Dishes).
- Live Order management: Accept / Reject incoming orders, mark Preparing, and mark Ready for Pickup.
- Full Menu CRUD: Add, edit, delete dishes, upload food images, update prices, and toggle dish availability.
- Restaurant profile & open/closed status management.

### 3. Delivery Partner Dashboard (Sidebar Console)
- Online / Offline availability toggle.
- View available delivery requests with pickup & drop locations and payout estimates.
- Accept delivery requests, view customer contact & address, confirm pickup (`Out for Delivery`), and mark orders as `Delivered`.
- Delivery history and earnings dashboard.

---

## Project Structure

```text
FOOD DELIVERY/
├── aws/
│   ├── iam-ec2-policy.json          # Least-privilege IAM policy for EC2 -> DynamoDB & SNS
│   └── nginx-cravecloud.conf        # Production Nginx reverse-proxy & SPA config
├── backend/
│   ├── app.py                       # Flask application factory & entrypoint
│   ├── config/
│   │   └── settings.py              # Environment-driven config (no hardcoded AWS secrets)
│   ├── models/
│   │   └── schemas.py               # DynamoDB schemas, bill calculator, coupons, validators
│   ├── routes/                      # REST API Blueprints (auth, restaurants, foods, cart, orders, delivery, reviews, notifications)
│   ├── services/
│   │   ├── auth_service.py          # Password hashing & RBAC JWT decorators
│   │   ├── dynamodb_service.py      # Unified AWS DynamoDB (boto3) + Local JSON adapter
│   │   ├── sns_service.py           # AWS SNS publisher + in-app notification log
│   │   └── seed_data.py             # Sample users, 6 restaurants, 20 dishes, orders, reviews
│   ├── scripts/
│   │   └── init_dynamodb.py         # Creates DynamoDB tables & GSIs in AWS
│   ├── tests/
│   │   └── test_api.py              # Automated pytest API & workflow suite
│   ├── .env.example
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── assets/
    │   ├── components/              # Navbar, CartDrawer, FoodCard, RestaurantCard, OrderTimeline, etc.
    │   ├── dashboards/              # RestaurantDashboard.jsx, DeliveryDashboard.jsx
    │   ├── pages/                   # HomePage, RestaurantDetailPage, CheckoutPage, OrdersPage, ProfilePage, AuthPage
    │   ├── services/                # Axios API client, AuthContext, CartContext
    │   ├── App.jsx
    │   └── main.jsx
    ├── package.json
    ├── tailwind.config.js
    └── vite.config.js
```

---

## DynamoDB Database Design

| Table Name | Partition Key | Global Secondary Index (GSI) | Purpose |
| :--- | :--- | :--- | :--- |
| `CraveCloud_Users` | `user_id` | `email-index` (`email`) | Customers, Owners, Partners, saved addresses |
| `CraveCloud_Restaurants` | `restaurant_id` | `owner_id-index` (`owner_id`) | Restaurant metadata, ratings, delivery fee, open status |
| `CraveCloud_FoodItems` | `food_id` | `restaurant_id-index` (`restaurant_id`) | Menu items, pricing, availability, veg flag |
| `CraveCloud_Orders` | `order_id` | `customer_id-index`, `restaurant_id-index` | Orders, itemized bill, payment & delivery status history |
| `CraveCloud_DeliveryPartners` | `partner_id` | `user_id-index` (`user_id`) | Vehicle details, zone, availability, earnings |
| `CraveCloud_Reviews` | `review_id` | `restaurant_id-index` (`restaurant_id`) | Customer ratings & feedback |
| `CraveCloud_Carts` | `user_id` | — | Persistent shopping cart & applied coupon |
| `CraveCloud_Notifications` | `notification_id` | `user_id-index` (`user_id`) | Notification inbox & AWS SNS dispatch logs |

---

## Local Setup & Execution

### Prerequisites
- **Python 3.10+**
- **Node.js 18+ and npm** (required for running/building the React frontend)

### 1. Backend Setup (Flask)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
python app.py
```
The Flask API starts at `http://127.0.0.1:5000`.
By default (`STORAGE_BACKEND=local`), it initializes a DynamoDB-compatible local JSON store at `backend/data/local_db.json` and auto-seeds sample data.

Run backend automated tests:
```powershell
cd backend
.\venv\Scripts\python.exe -m pytest -v
```

### 2. Frontend Setup (React + Vite + Tailwind)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser. Vite proxies `/api` and `/uploads` requests directly to Flask on port `5000`.

### Demo Accounts (Pre-seeded)
| Role | Email | Password |
| :--- | :--- | :--- |
| Customer | `customer@cravecloud.com` | `Customer@123` |
| Restaurant Owner | `owner@spicegarden.com` | `Owner@123` |
| Delivery Partner | `partner@cravecloud.com` | `Partner@123` |

---

## Step-by-Step AWS Cloud Deployment (EC2 + DynamoDB + IAM + SNS)

### Step 1: Create AWS IAM Role for EC2
1. Open **AWS IAM Console -> Roles -> Create role**.
2. Select **AWS service -> EC2**.
3. Create an inline policy using the least-privilege permissions in [`aws/iam-ec2-policy.json`](aws/iam-ec2-policy.json) (grants scoped `dynamodb:*` on `CraveCloud_*` tables and `sns:Publish` on your SNS topic).
4. Name the role `CraveCloudEC2Role`.

### Step 2: Create AWS SNS Topic
1. Open **AWS SNS Console -> Topics -> Create topic** (Standard).
2. Name it `cravecloud-order-events`.
3. Copy the **Topic ARN** (e.g., `arn:aws:sns:ap-south-1:123456789012:cravecloud-order-events`).
4. Add Email/SMS subscriptions to receive live order confirmation, kitchen prep, and delivery alerts.

### Step 3: Launch & Configure AWS EC2 Instance
1. Launch an **Ubuntu 22.04 LTS** EC2 instance (`t2.micro` or `t3.small`).
2. Attach the IAM Instance Profile **`CraveCloudEC2Role`** (this avoids storing `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` on disk!).
3. Configure Security Group inbound rules:
   - `SSH (22)` from your IP
   - `HTTP (80)` from `0.0.0.0/0`
   - `HTTPS (443)` from `0.0.0.0/0`

### Step 4: Deploy Backend & Frontend on EC2
SSH into your EC2 instance and run:
```bash
sudo apt update && sudo apt install -y python3-pip python3-venv nodejs npm nginx git

# Clone/copy project into /var/www/cravecloud
cd /var/www/cravecloud/backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Configure production environment variables
cat <<EOF > .env
FLASK_ENV=production
FLASK_DEBUG=false
PORT=5000
SECRET_KEY=$(python3 -c 'import secrets; print(secrets.token_hex(32))')
JWT_SECRET_KEY=$(python3 -c 'import secrets; print(secrets.token_hex(32))')
STORAGE_BACKEND=aws
AWS_REGION=ap-south-1
DYNAMODB_TABLE_PREFIX=CraveCloud_
SNS_TOPIC_ARN=arn:aws:sns:ap-south-1:YOUR_ACCOUNT_ID:cravecloud-order-events
EOF

# Provision DynamoDB tables in AWS
python scripts/init_dynamodb.py

# Build React production bundle
cd /var/www/cravecloud/frontend
npm install
npm run build
```

### Step 5: Run Flask with Gunicorn + Systemd & Nginx
Create `/etc/systemd/system/cravecloud.service`:
```ini
[Unit]
Description=CraveCloud Gunicorn Flask Service
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/var/www/cravecloud/backend
EnvironmentFile=/var/www/cravecloud/backend/.env
ExecStart=/var/www/cravecloud/backend/venv/bin/gunicorn --workers 3 --bind 127.0.0.1:5000 app:app
Restart=always

[Install]
WantedBy=multi-user.target
```

Enable services and Nginx:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now cravecloud
sudo cp /var/www/cravecloud/aws/nginx-cravecloud.conf /etc/nginx/sites-available/cravecloud
sudo ln -s /etc/nginx/sites-available/cravecloud /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx
```

Visit `http://<EC2_PUBLIC_IP>` to access your live cloud-hosted CraveCloud Food Delivery platform!
