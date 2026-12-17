#!/usr/bin/env bash
set -euo pipefail

# One-command AWS EC2 deployment script for CraveCloud
# Usage: bash ec2-deploy.sh [SNS_TOPIC_ARN] [AWS_REGION]

SNS_TOPIC_ARN="${1:-}"
AWS_REGION="${2:-ap-south-1}"
REPO_URL="https://github.com/harijanavamshi9-pixel/cravecloud-food-delivery.git"
APP_DIR="/var/www/cravecloud"
RUN_USER="${SUDO_USER:-$(whoami)}"

echo "==> [1/6] Adding swap if low memory (for Vite frontend build on t2.micro)..."
if [ "$(free -m | awk '/^Mem:/{print $2}')" -lt 1500 ] && [ ! -f /swapfile ]; then
  sudo fallocate -l 1G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
fi

echo "==> [2/6] Installing system packages (Python, Node.js, Nginx, Git)..."
sudo apt-get update -y
sudo apt-get install -y python3-pip python3-venv nodejs npm nginx git curl

echo "==> [3/6] Fetching CraveCloud repository into $APP_DIR..."
sudo mkdir -p /var/www
sudo chown -R "$RUN_USER:$RUN_USER" /var/www
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull origin main
else
  rm -rf "$APP_DIR"
  git clone "$REPO_URL" "$APP_DIR"
fi

echo "==> [4/6] Setting up Flask backend and DynamoDB tables..."
cd "$APP_DIR/backend"
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt

SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
JWT_SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"

cat > "$APP_DIR/backend/.env" <<EOF
FLASK_ENV=production
FLASK_DEBUG=false
PORT=5000
SECRET_KEY=$SECRET_KEY
JWT_SECRET_KEY=$JWT_SECRET_KEY
STORAGE_BACKEND=aws
AWS_REGION=$AWS_REGION
DYNAMODB_TABLE_PREFIX=CraveCloud_
SNS_TOPIC_ARN=$SNS_TOPIC_ARN
EOF

python "$APP_DIR/backend/scripts/init_dynamodb.py"
# Seed initial data by initializing app context once
python -c "import sys; sys.path.insert(0, '$APP_DIR/backend'); import app"

echo "==> [5/6] Building React frontend..."
cd "$APP_DIR/frontend"
npm install
npm run build

echo "==> [6/6] Starting Gunicorn service and Nginx..."
sudo tee /etc/systemd/system/cravecloud.service > /dev/null <<EOF
[Unit]
Description=CraveCloud Gunicorn Flask Service
After=network.target

[Service]
User=$RUN_USER
WorkingDirectory=$APP_DIR/backend
EnvironmentFile=$APP_DIR/backend/.env
ExecStart=$APP_DIR/backend/venv/bin/gunicorn --workers 2 --bind 127.0.0.1:5000 app:app
Restart=always

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now cravecloud
sudo systemctl restart cravecloud

sudo cp "$APP_DIR/aws/nginx-cravecloud.conf" /etc/nginx/sites-available/cravecloud
sudo ln -sf /etc/nginx/sites-available/cravecloud /etc/nginx/sites-enabled/cravecloud
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx

TOKEN=$(curl -s -X PUT "http://169.254.169.254/latest/api/token" -H "X-aws-ec2-metadata-token-ttl-seconds: 60" || true)
PUBLIC_IP=$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/public-ipv4 || hostname -I | awk '{print $1}')

echo ""
echo "=========================================="
echo " CraveCloud deployed successfully on AWS! "
echo " Live URL: http://$PUBLIC_IP"
echo " Health:   http://$PUBLIC_IP/api/health"
echo "=========================================="
