from sqlalchemy import Column, Integer, String, DateTime, Date, Float, Text
from sqlalchemy.sql import func
from .database import Base

class ShopSettings(Base):
    __tablename__ = "shop_settings"

    id = Column(Integer, primary_key=True, index=True)
    shop_name = Column(String(120), nullable=False, default="My SmartDukaan")
    owner_name = Column(String(120), nullable=False, default="Shop Owner")
    address = Column(String(300), nullable=True, default="")
    phone = Column(String(30), nullable=True, default="")
    upi_id = Column(String(120), nullable=True, default="")
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(160), nullable=False, index=True)
    category = Column(String(80), nullable=False, default="Other", index=True)
    brand = Column(String(120), nullable=True, default="")
    # Barcode is nullable so older/manual products without a barcode remain valid.
    product_code = Column(String(180), nullable=True, unique=True, index=True)
    unit = Column(String(30), nullable=False, default="pcs")
    mrp = Column(Float, nullable=False, default=0)
    purchase_price = Column(Float, nullable=False, default=0)
    selling_price = Column(Float, nullable=False, default=0)
    stock_quantity = Column(Float, nullable=False, default=0)
    min_stock = Column(Float, nullable=False, default=5)
    manufacturing_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=True)
    description = Column(Text, nullable=True, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Sale(Base):
    __tablename__ = "sales"

    id = Column(Integer, primary_key=True, index=True)
    invoice_number = Column(String(40), unique=True, nullable=True, index=True)
    customer_name = Column(String(160), nullable=False, default="Walk-in customer")
    subtotal = Column(Float, nullable=False, default=0)
    discount_amount = Column(Float, nullable=False, default=0)
    discount_percent = Column(Float, nullable=False, default=0)
    total_amount = Column(Float, nullable=False, default=0)
    status = Column(String(30), nullable=False, default="PENDING_PAYMENT", index=True)
    payment_method = Column(String(20), nullable=False, default="PENDING")
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class SaleItem(Base):
    __tablename__ = "sale_items"

    id = Column(Integer, primary_key=True, index=True)
    sale_id = Column(Integer, nullable=False, index=True)
    product_id = Column(Integer, nullable=True, index=True)
    product_name = Column(String(160), nullable=False)
    product_code = Column(String(180), nullable=True)
    unit = Column(String(30), nullable=False, default="pcs")
    quantity = Column(Float, nullable=False)
    unit_price = Column(Float, nullable=False)
    line_total = Column(Float, nullable=False)


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    sale_id = Column(Integer, nullable=False, unique=True, index=True)
    method = Column(String(20), nullable=False)
    amount = Column(Float, nullable=False)
    amount_received = Column(Float, nullable=False, default=0)
    change_amount = Column(Float, nullable=False, default=0)
    reference = Column(String(160), nullable=True, default="")
    confirmation_note = Column(String(300), nullable=True, default="")
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class LooseBarcodeProduct(Base):
    __tablename__ = "loose_barcode_products"

    id = Column(Integer, primary_key=True, index=True)
    barcode = Column(String(13), nullable=False, unique=True, index=True)
    name = Column(String(160), nullable=False)
    category = Column(String(80), nullable=False, default="Other")
    unit = Column(String(10), nullable=False)  # kg or litre: canonical pricing/quantity unit
    price_per_unit = Column(Float, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class OwnerAccount(Base):
    __tablename__ = "owner_accounts"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), nullable=False, unique=True, index=True)
    password_hash = Column(String(512), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    id = Column(Integer, primary_key=True, index=True)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    owner_id = Column(Integer, nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
