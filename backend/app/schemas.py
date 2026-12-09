from datetime import date, datetime
from pydantic import BaseModel, ConfigDict, Field, model_validator

class ShopSettingsUpdate(BaseModel):
    shop_name: str = Field(min_length=1, max_length=120)
    owner_name: str = Field(min_length=1, max_length=120)
    address: str = Field(default="", max_length=300)
    phone: str = Field(default="", max_length=30)
    upi_id: str = Field(default="", max_length=120)

class ShopSettingsOut(ShopSettingsUpdate):
    id: int
    model_config = ConfigDict(from_attributes=True)

class ProductBase(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(default="Other", min_length=1, max_length=80)
    brand: str = Field(default="", max_length=120)
    product_code: str | None = Field(default=None, max_length=180)
    unit: str = Field(default="pcs", max_length=30)
    mrp: float = Field(ge=0)
    purchase_price: float = Field(ge=0)
    selling_price: float = Field(ge=0)
    stock_quantity: float = Field(ge=0)
    min_stock: float = Field(default=5, ge=0)
    manufacturing_date: date | None = None
    expiry_date: date | None = None
    description: str = Field(default="", max_length=2000)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.manufacturing_date and self.expiry_date:
            if self.expiry_date < self.manufacturing_date:
                raise ValueError("Expiry date cannot be before manufacturing date")
        return self

class ProductCreate(ProductBase):
    pass

class ProductUpdate(ProductBase):
    pass

class ProductOut(ProductBase):
    id: int
    created_at: datetime | None = None
    model_config = ConfigDict(from_attributes=True)


class AdHocLooseItem(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(min_length=1, max_length=80)
    unit: str = Field(pattern="^(kg|litre)$")
    price_per_unit: float = Field(gt=0)
    scanned_barcode: str = Field(default="", max_length=80)


class SaleItemCreate(BaseModel):
    product_id: int | None = Field(default=None, gt=0)
    loose_barcode: str | None = Field(default=None, min_length=13, max_length=13)
    loose_item: AdHocLooseItem | None = None
    quantity: float = Field(gt=0)

    @model_validator(mode="after")
    def require_one_item_source(self):
        sources = sum(bool(value) for value in (self.product_id, self.loose_barcode, self.loose_item))
        if sources != 1:
            raise ValueError("Each bill item must reference one inventory product or one loose-product definition.")
        return self

class SaleCreate(BaseModel):
    customer_name: str = Field(default="Walk-in customer", min_length=1, max_length=160)
    discount_percent: float = Field(default=0, ge=0, le=100)
    pay_later: bool = False
    items: list[SaleItemCreate] = Field(min_length=1, max_length=200)


class PaymentCreate(BaseModel):
    method: str = Field(pattern="^(CASH|UPI)$")
    amount_received: float | None = Field(default=None, ge=0)
    reference: str = Field(default="", max_length=160)
    confirmed: bool = False


class LooseBarcodeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(min_length=1, max_length=80)
    unit: str = Field(pattern="^(kg|litre)$")
    price_per_unit: float = Field(gt=0)
