import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from config.settings import Config
from models.schemas import get_dynamodb_table_schemas
from services.dynamodb_service import AWSDynamoDBStore


def main():
    print(f"Initializing DynamoDB tables in region={Config.AWS_REGION}...")
    if Config.DYNAMODB_ENDPOINT_URL:
        print(f"Using custom endpoint: {Config.DYNAMODB_ENDPOINT_URL}")
    store = AWSDynamoDBStore(Config.TABLES)
    tables = store.ensure_tables()
    print("Ready tables:")
    for t in tables:
        print(f" - {t}")


if __name__ == "__main__":
    main()
