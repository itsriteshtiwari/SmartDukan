"""Create or reset the single SmartDukaan owner login interactively."""
import getpass
import re
from app.database import Base, engine, SessionLocal
from app.models import OwnerAccount
from app.main import _password_hash

OWNER_EMAIL = "riteshtiwari99999@gmail.com"

def main():
    email = input(f"Owner email [{OWNER_EMAIL}]: ").strip().lower() or OWNER_EMAIL
    if email != OWNER_EMAIL:
        raise SystemExit(f"This installation is configured for {OWNER_EMAIL}.")
    password = getpass.getpass("Set owner password (minimum 8 characters): ")
    if len(password) < 8 or not re.search(r"[A-Z]", password) or not re.search(r"[a-z]", password) or not any(ch.isdigit() for ch in password) or not re.search(r"[^A-Za-z0-9]", password):
        raise SystemExit("Use at least 8 characters including uppercase, lowercase, number, and special character.")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        owner = db.query(OwnerAccount).first()
        if owner:
            owner.email = email
            owner.password_hash = _password_hash(password)
            db.query(__import__("app.models", fromlist=["AuthSession"]).AuthSession).delete()
        else:
            db.add(OwnerAccount(email=email, password_hash=_password_hash(password)))
        db.commit()
        print(f"Owner account saved for {email}.")
    finally:
        db.close()

if __name__ == "__main__":
    main()
