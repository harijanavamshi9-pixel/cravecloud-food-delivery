import json
import logging
from typing import Any, Dict, List, Optional

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from config.settings import Config
from models.schemas import generate_id, utc_now_iso
from services.dynamodb_service import db

logger = logging.getLogger(__name__)


EVENT_TEMPLATES = {
    "ORDER_CONFIRMED": {
        "subject": "Order Confirmed - CraveCloud",
        "title": "Order Confirmed",
        "message": "Your order #{order_short} from {restaurant_name} has been placed! Total: Rs.{total:.2f}.",
    },
    "ORDER_ACCEPTED": {
        "subject": "Restaurant Accepted Order - CraveCloud",
        "title": "Order Accepted",
        "message": "{restaurant_name} accepted your order #{order_short} and is getting ready to cook.",
    },
    "ORDER_PREPARING": {
        "subject": "Food Preparation Update - CraveCloud",
        "title": "Preparing Your Food",
        "message": "The kitchen at {restaurant_name} is freshly preparing order #{order_short}.",
    },
    "ORDER_READY": {
        "subject": "Order Ready for Pickup - CraveCloud",
        "title": "Ready for Pickup",
        "message": "Order #{order_short} at {restaurant_name} is packed and awaiting a delivery partner.",
    },
    "OUT_FOR_DELIVERY": {
        "subject": "Out for Delivery - CraveCloud",
        "title": "Out for Delivery",
        "message": "{partner_name} picked up order #{order_short} and is on the way to you!",
    },
    "ORDER_DELIVERED": {
        "subject": "Order Delivered - CraveCloud",
        "title": "Order Delivered",
        "message": "Order #{order_short} has been delivered. Enjoy your meal! Please rate your experience.",
    },
    "ORDER_CANCELLED": {
        "subject": "Order Cancelled - CraveCloud",
        "title": "Order Cancelled",
        "message": "Order #{order_short} from {restaurant_name} was cancelled. {extra}",
    },
    "ORDER_REJECTED": {
        "subject": "Order Declined by Restaurant - CraveCloud",
        "title": "Order Declined",
        "message": "{restaurant_name} could not accept order #{order_short}. Any paid amount is refunded.",
    },
}


class SNSNotificationService:
    """Publishes real-time notifications via AWS SNS and persists in-app notification logs."""

    def __init__(self):
        self._client = None

    def _get_sns_client(self):
        if self._client is not None:
            return self._client
        kwargs: Dict[str, Any] = {"region_name": Config.AWS_REGION}
        if Config.AWS_ACCESS_KEY_ID and Config.AWS_SECRET_ACCESS_KEY:
            kwargs["aws_access_key_id"] = Config.AWS_ACCESS_KEY_ID
            kwargs["aws_secret_access_key"] = Config.AWS_SECRET_ACCESS_KEY
        self._client = boto3.client("sns", **kwargs)
        return self._client

    def publish_order_event(
        self,
        event_type: str,
        order: Dict[str, Any],
        target_user_ids: Optional[List[str]] = None,
        extra: str = "",
    ) -> Dict[str, Any]:
        template = EVENT_TEMPLATES.get(
            event_type,
            {
                "subject": f"CraveCloud Update: {event_type}",
                "title": event_type.replace("_", " ").title(),
                "message": "Update on order #{order_short}.",
            },
        )
        order_short = str(order.get("order_id", ""))[-6:].upper()
        message_text = template["message"].format(
            order_short=order_short,
            restaurant_name=order.get("restaurant_name", "Restaurant"),
            total=float(order.get("total_amount", 0)),
            partner_name=order.get("delivery_partner_name") or "Your delivery partner",
            extra=extra,
        ).strip()

        sns_message_id = None
        sns_status = "simulated_local"

        if Config.SNS_TOPIC_ARN:
            try:
                client = self._get_sns_client()
                payload = {
                    "event_type": event_type,
                    "order_id": order.get("order_id"),
                    "order_status": order.get("order_status"),
                    "restaurant_id": order.get("restaurant_id"),
                    "customer_id": order.get("customer_id"),
                    "message": message_text,
                    "timestamp": utc_now_iso(),
                }
                resp = client.publish(
                    TopicArn=Config.SNS_TOPIC_ARN,
                    Subject=template["subject"][:100],
                    Message=json.dumps(
                        {
                            "default": message_text,
                            "email": message_text,
                            "sms": message_text[:140],
                            "payload": payload,
                        }
                    ),
                    MessageAttributes={
                        "event_type": {
                            "DataType": "String",
                            "StringValue": event_type,
                        }
                    },
                )
                sns_message_id = resp.get("MessageId")
                sns_status = "published_aws_sns"
            except (BotoCoreError, ClientError) as exc:
                logger.warning("AWS SNS publish failed (continuing with in-app log): %s", exc)
                sns_status = f"sns_fallback: {str(exc)}"

        recipients = target_user_ids or [order.get("customer_id")]
        created_records = []
        now = utc_now_iso()
        for uid in recipients:
            if not uid:
                continue
            record = {
                "notification_id": generate_id("notif"),
                "user_id": uid,
                "order_id": order.get("order_id"),
                "event_type": event_type,
                "title": template["title"],
                "message": message_text,
                "channel": "aws_sns" if sns_message_id else "in_app_sns_sim",
                "sns_message_id": sns_message_id or generate_id("sns_local"),
                "sns_status": sns_status,
                "is_read": False,
                "created_at": now,
            }
            db.put("notifications", "notification_id", record)
            created_records.append(record)

        return {
            "event_type": event_type,
            "sns_status": sns_status,
            "sns_message_id": sns_message_id,
            "notifications": created_records,
        }


sns_service = SNSNotificationService()
