import json
import os
import threading
from typing import Any, Dict, List, Optional

import boto3
from boto3.dynamodb.conditions import Attr, Key
from botocore.exceptions import ClientError

from config.settings import Config
from models.schemas import (
    from_dynamodb_safe,
    get_dynamodb_table_schemas,
    to_dynamodb_safe,
)


class LocalDynamoDBStore:
    """Thread-safe local JSON store mirroring AWS DynamoDB table semantics for local development/testing."""

    def __init__(self, db_path: str, table_names: Dict[str, str]):
        self.db_path = db_path
        self.table_names = table_names
        self._lock = threading.RLock()
        self._ensure_file()

    def _ensure_file(self) -> None:
        os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
        if not os.path.exists(self.db_path):
            initial = {table_name: {} for table_name in self.table_names.values()}
            with open(self.db_path, "w", encoding="utf-8") as f:
                json.dump(initial, f, indent=2)

    def _read_db(self) -> Dict[str, Dict[str, Any]]:
        self._ensure_file()
        with open(self.db_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        for table_name in self.table_names.values():
            data.setdefault(table_name, {})
        return data

    def _write_db(self, data: Dict[str, Dict[str, Any]]) -> None:
        tmp_path = f"{self.db_path}.tmp"
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        os.replace(tmp_path, self.db_path)

    def ensure_tables(self) -> List[str]:
        with self._lock:
            data = self._read_db()
            self._write_db(data)
            return list(self.table_names.values())

    def put_item(self, table_name: str, key_field: str, item: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock:
            data = self._read_db()
            table = data.setdefault(table_name, {})
            key_val = str(item[key_field])
            table[key_val] = item
            self._write_db(data)
            return dict(item)

    def get_item(self, table_name: str, key_field: str, key_value: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            data = self._read_db()
            item = data.get(table_name, {}).get(str(key_value))
            return dict(item) if item else None

    def update_item(
        self, table_name: str, key_field: str, key_value: str, updates: Dict[str, Any]
    ) -> Optional[Dict[str, Any]]:
        with self._lock:
            data = self._read_db()
            table = data.setdefault(table_name, {})
            item = table.get(str(key_value))
            if not item:
                return None
            item.update(updates)
            table[str(key_value)] = item
            self._write_db(data)
            return dict(item)

    def delete_item(self, table_name: str, key_field: str, key_value: str) -> bool:
        with self._lock:
            data = self._read_db()
            table = data.get(table_name, {})
            if str(key_value) in table:
                del table[str(key_value)]
                self._write_db(data)
                return True
            return False

    def scan_items(
        self, table_name: str, filters: Optional[Dict[str, Any]] = None
    ) -> List[Dict[str, Any]]:
        with self._lock:
            data = self._read_db()
            items = [dict(v) for v in data.get(table_name, {}).values()]
            if not filters:
                return items
            return [
                item
                for item in items
                if all(item.get(k) == v for k, v in filters.items())
            ]

    def query_index(
        self, table_name: str, index_name: str, attr_name: str, attr_value: Any
    ) -> List[Dict[str, Any]]:
        return self.scan_items(table_name, {attr_name: attr_value})


class AWSDynamoDBStore:
    """Production AWS DynamoDB store powered by boto3."""

    def __init__(self, table_names: Dict[str, str]):
        self.table_names = table_names
        session_kwargs: Dict[str, Any] = {"region_name": Config.AWS_REGION}
        if Config.AWS_ACCESS_KEY_ID and Config.AWS_SECRET_ACCESS_KEY:
            session_kwargs["aws_access_key_id"] = Config.AWS_ACCESS_KEY_ID
            session_kwargs["aws_secret_access_key"] = Config.AWS_SECRET_ACCESS_KEY

        resource_kwargs: Dict[str, Any] = dict(session_kwargs)
        client_kwargs: Dict[str, Any] = dict(session_kwargs)
        if Config.DYNAMODB_ENDPOINT_URL:
            resource_kwargs["endpoint_url"] = Config.DYNAMODB_ENDPOINT_URL
            client_kwargs["endpoint_url"] = Config.DYNAMODB_ENDPOINT_URL

        self.resource = boto3.resource("dynamodb", **resource_kwargs)
        self.client = boto3.client("dynamodb", **client_kwargs)

    def ensure_tables(self) -> List[str]:
        existing = set(self.client.list_tables().get("TableNames", []))
        created_or_ready = []
        for schema in get_dynamodb_table_schemas(self.table_names):
            t_name = schema["TableName"]
            if t_name not in existing:
                self.client.create_table(**schema)
                waiter = self.client.get_waiter("table_exists")
                waiter.wait(TableName=t_name)
            created_or_ready.append(t_name)
        return created_or_ready

    def put_item(self, table_name: str, key_field: str, item: Dict[str, Any]) -> Dict[str, Any]:
        table = self.resource.Table(table_name)
        table.put_item(Item=to_dynamodb_safe(item))
        return dict(item)

    def get_item(self, table_name: str, key_field: str, key_value: str) -> Optional[Dict[str, Any]]:
        table = self.resource.Table(table_name)
        resp = table.get_item(Key={key_field: str(key_value)})
        item = resp.get("Item")
        return from_dynamodb_safe(item) if item else None

    def update_item(
        self, table_name: str, key_field: str, key_value: str, updates: Dict[str, Any]
    ) -> Optional[Dict[str, Any]]:
        if not updates:
            return self.get_item(table_name, key_field, key_value)
        table = self.resource.Table(table_name)
        expr_parts = []
        expr_names = {}
        expr_vals = {}
        for idx, (k, v) in enumerate(updates.items()):
            name_placeholder = f"#f{idx}"
            val_placeholder = f":v{idx}"
            expr_parts.append(f"{name_placeholder} = {val_placeholder}")
            expr_names[name_placeholder] = k
            expr_vals[val_placeholder] = to_dynamodb_safe(v)

        try:
            resp = table.update_item(
                Key={key_field: str(key_value)},
                UpdateExpression="SET " + ", ".join(expr_parts),
                ExpressionAttributeNames=expr_names,
                ExpressionAttributeValues=expr_vals,
                ConditionExpression=Attr(key_field).exists(),
                ReturnValues="ALL_NEW",
            )
            return from_dynamodb_safe(resp.get("Attributes"))
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return None
            raise

    def delete_item(self, table_name: str, key_field: str, key_value: str) -> bool:
        table = self.resource.Table(table_name)
        try:
            table.delete_item(
                Key={key_field: str(key_value)},
                ConditionExpression=Attr(key_field).exists(),
            )
            return True
        except ClientError as exc:
            if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise

    def scan_items(
        self, table_name: str, filters: Optional[Dict[str, Any]] = None
    ) -> List[Dict[str, Any]]:
        table = self.resource.Table(table_name)
        scan_kwargs: Dict[str, Any] = {}
        if filters:
            filter_expr = None
            for k, v in filters.items():
                cond = Attr(k).eq(to_dynamodb_safe(v))
                filter_expr = cond if filter_expr is None else filter_expr & cond
            scan_kwargs["FilterExpression"] = filter_expr

        items: List[Dict[str, Any]] = []
        resp = table.scan(**scan_kwargs)
        items.extend(from_dynamodb_safe(resp.get("Items", [])))
        while "LastEvaluatedKey" in resp:
            scan_kwargs["ExclusiveStartKey"] = resp["LastEvaluatedKey"]
            resp = table.scan(**scan_kwargs)
            items.extend(from_dynamodb_safe(resp.get("Items", [])))
        return items

    def query_index(
        self, table_name: str, index_name: str, attr_name: str, attr_value: Any
    ) -> List[Dict[str, Any]]:
        table = self.resource.Table(table_name)
        resp = table.query(
            IndexName=index_name,
            KeyConditionExpression=Key(attr_name).eq(to_dynamodb_safe(attr_value)),
        )
        items = from_dynamodb_safe(resp.get("Items", []))
        while "LastEvaluatedKey" in resp:
            resp = table.query(
                IndexName=index_name,
                KeyConditionExpression=Key(attr_name).eq(to_dynamodb_safe(attr_value)),
                ExclusiveStartKey=resp["LastEvaluatedKey"],
            )
            items.extend(from_dynamodb_safe(resp.get("Items", [])))
        return items


class DatabaseService:
    """Unified repository layer over AWS DynamoDB or LocalDynamoDBStore."""

    def __init__(self):
        self.tables = Config.TABLES
        self.backend_mode = Config.STORAGE_BACKEND
        if self.backend_mode == "aws" or Config.DYNAMODB_ENDPOINT_URL:
            self.store = AWSDynamoDBStore(self.tables)
        else:
            self.store = LocalDynamoDBStore(Config.LOCAL_DB_PATH, self.tables)

    def init_tables(self) -> List[str]:
        return self.store.ensure_tables()

    # Generic helpers
    def put(self, table_key: str, key_field: str, item: Dict[str, Any]) -> Dict[str, Any]:
        return self.store.put_item(self.tables[table_key], key_field, item)

    def get(self, table_key: str, key_field: str, key_value: str) -> Optional[Dict[str, Any]]:
        return self.store.get_item(self.tables[table_key], key_field, key_value)

    def update(
        self, table_key: str, key_field: str, key_value: str, updates: Dict[str, Any]
    ) -> Optional[Dict[str, Any]]:
        return self.store.update_item(self.tables[table_key], key_field, key_value, updates)

    def delete(self, table_key: str, key_field: str, key_value: str) -> bool:
        return self.store.delete_item(self.tables[table_key], key_field, key_value)

    def scan(self, table_key: str, filters: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        return self.store.scan_items(self.tables[table_key], filters)

    def query_index(
        self, table_key: str, index_name: str, attr_name: str, attr_value: Any
    ) -> List[Dict[str, Any]]:
        return self.store.query_index(self.tables[table_key], index_name, attr_name, attr_value)


db = DatabaseService()
