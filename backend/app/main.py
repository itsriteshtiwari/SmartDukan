from fastapi import FastAPI, Depends, HTTPException, Query, Request as FastAPIRequest, Body
import secrets
import hashlib
import hmac

from datetime import datetime, timedelta, timezone
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_, text
from urllib.request import Request as URLRequest, urlopen
from urllib.error import URLError, HTTPError
import json
import os
from pathlib import Path
import re
from .database import Base, engine, get_db
from .models import ShopSettings, Product, Sale, SaleItem, Payment, LooseBarcodeProduct, OwnerAccount, AuthSession
from .schemas import ShopSettingsUpdate, ShopSettingsOut, ProductCreate, ProductUpdate, ProductOut, SaleCreate, PaymentCreate, LooseBarcodeCreate

Base.metadata.create_all(bind=engine)

# Lightweight migration for users upgrading from Phase 2 SQLite database.
# create_all() creates tables but does not add columns to existing tables.
with engine.begin() as connection:
    columns = [row[1] for row in connection.execute(text("PRAGMA table_info(products)")).fetchall()]
    if "product_code" not in columns:
        connection.execute(text("ALTER TABLE products ADD COLUMN product_code VARCHAR(180)"))
    connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_products_product_code ON products(product_code)"))

    # Phase 6: add discount percentage to existing sales databases.
    sales_table = connection.execute(
        text("SELECT name FROM sqlite_master WHERE type='table' AND name='sales'")
    ).fetchone()
    if sales_table:
        sales_columns = [row[1] for row in connection.execute(text("PRAGMA table_info(sales)")).fetchall()]
        if "discount_percent" not in sales_columns:
            connection.execute(text("ALTER TABLE sales ADD COLUMN discount_percent FLOAT NOT NULL DEFAULT 0"))

app = FastAPI(
    title="SmartDukaan API",
    description="Retail management API — SmartDukaan Phase 5 Billing",
    version="5.0.0",
)


def _password_hash(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"


def _verify_password(password: str, stored: str) -> bool:
    try:
        scheme, salt_hex, digest_hex = stored.split("$", 2)
        if scheme != "scrypt":
            return False
        actual = hashlib.scrypt(password.encode("utf-8"), salt=bytes.fromhex(salt_hex), n=2**14, r=8, p=1)
        return hmac.compare_digest(actual.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


@app.middleware("http")
async def require_owner_session(request: FastAPIRequest, call_next):
    if request.url.path.startswith("/api/") and request.url.path != "/api/auth/login":
        authorization = request.headers.get("Authorization", "")
        token = authorization.removeprefix("Bearer ").strip() if authorization.startswith("Bearer ") else ""
        if not token:
            return JSONResponse(status_code=401, content={"detail": "Please sign in to continue."})
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        db = next(get_db())
        try:
            session = db.query(AuthSession).filter(AuthSession.token_hash == token_hash).first()
            if not session or session.expires_at.replace(tzinfo=timezone.utc) <= datetime.now(timezone.utc):
                if session:
                    db.delete(session)
                    db.commit()
                return JSONResponse(status_code=401, content={"detail": "Your session has expired. Please sign in again."})
        finally:
            db.close()
    return await call_next(request)


@app.post("/api/auth/login")
def owner_login(payload: dict = Body(...), db: Session = Depends(get_db)):
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    owner = db.query(OwnerAccount).filter(OwnerAccount.email == email).first()
    if not owner or not _verify_password(password, owner.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token = secrets.token_urlsafe(48)
    expires = datetime.now(timezone.utc) + timedelta(hours=12)
    db.add(AuthSession(token_hash=hashlib.sha256(token.encode("utf-8")).hexdigest(),
                       owner_id=owner.id, expires_at=expires.replace(tzinfo=None)))
    db.commit()
    return {"access_token": token, "token_type": "bearer", "expires_in": 43200, "email": owner.email}


@app.post("/api/auth/logout")
def owner_logout(request: FastAPIRequest, db: Session = Depends(get_db)):
    token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    if token:
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        db.query(AuthSession).filter(AuthSession.token_hash == token_hash).delete()
        db.commit()
    return {"message": "Signed out."}



def get_or_create_settings(db: Session):
    settings = db.query(ShopSettings).first()
    if settings is None:
        settings = ShopSettings(shop_name="My SmartDukaan", owner_name="Shop Owner", address="", phone="", upi_id="")
        db.add(settings)
        db.commit()
        db.refresh(settings)
    return settings

@app.get("/health")
def health():
    return {"status": "ok", "app": "SmartDukaan API", "phase": 5}

@app.get("/api/settings", response_model=ShopSettingsOut)
def read_settings(db: Session = Depends(get_db)):
    return get_or_create_settings(db)

@app.put("/api/settings", response_model=ShopSettingsOut)
def update_settings(payload: ShopSettingsUpdate, db: Session = Depends(get_db)):
    settings = get_or_create_settings(db)
    for key, value in payload.model_dump().items():
        setattr(settings, key, value)
    db.commit()
    db.refresh(settings)
    return settings

@app.get("/api/products", response_model=list[ProductOut])
def list_products(
    search: str = Query(default="", max_length=160),
    category: str = Query(default="", max_length=80),
    low_stock: bool = False,
    db: Session = Depends(get_db),
):
    query = db.query(Product)
    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(or_(Product.name.ilike(term), Product.brand.ilike(term), Product.product_code.ilike(term)))
    if category.strip() and category.lower() != "all":
        query = query.filter(Product.category == category)
    if low_stock:
        query = query.filter(Product.stock_quantity <= Product.min_stock)
    return query.order_by(Product.name.asc()).all()

@app.get("/api/products/categories")
def product_categories(db: Session = Depends(get_db)):
    categories = db.query(Product.category).distinct().order_by(Product.category).all()
    return [row[0] for row in categories]

@app.get("/api/products/summary")
def product_summary(db: Session = Depends(get_db)):
    products = db.query(Product).all()
    return {
        "total_products": len(products),
        "total_units": round(sum(p.stock_quantity for p in products), 2),
        "low_stock_count": sum(1 for p in products if p.stock_quantity <= p.min_stock),
        "inventory_cost_value": round(sum(p.purchase_price * p.stock_quantity for p in products), 2),
        "inventory_selling_value": round(sum(p.selling_price * p.stock_quantity for p in products), 2),
    }

@app.post("/api/products", response_model=ProductOut, status_code=201)
def create_product(payload: ProductCreate, db: Session = Depends(get_db)):
    data = payload.model_dump()
    if not data.get("product_code"):
        data["product_code"] = None
    product = Product(**data)
    db.add(product)
    db.commit()
    db.refresh(product)
    return product

@app.get("/api/products/scan/{code}", response_model=ProductOut)
def find_scanned_product(code: str, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.product_code == code).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product code is not registered")
    return product

@app.get("/api/products/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product

@app.put("/api/products/{product_id}", response_model=ProductOut)
def update_product(product_id: int, payload: ProductUpdate, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    for key, value in payload.model_dump().items():
        setattr(product, key, value)
    db.commit()
    db.refresh(product)
    return product

@app.delete("/api/products/{product_id}")
def delete_product(product_id: int, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    db.delete(product)
    db.commit()
    return {"message": "Product deleted successfully", "id": product_id}


KNOWN_BARCODE_PRODUCTS = {
    "8901786100125": {
        "name": "Everest Garam Masala Powder Sachet",
        "category": "Spices",
        "brand": "Everest",
        "quantity": "12 g",
        "product_code": "8901786100125",
        "mrp": 10,
        "manufacturing_date": "",
        "expiry_date": "",
        "image_url": "",
        "description": "12 g sachet. Catalogue MRP ₹10; confirm against the printed pack."
    }
,
    "8901023015397": {
        "name": "Godrej aer Power Pocket Bathroom Freshener Assorted Pack",
        "category": "Household Care",
        "brand": "Godrej aer",
        "quantity": "30 g (3 x 10 g)",
        "product_code": "8901023015397",
        "mrp": 180,
        "manufacturing_date": "",
        "expiry_date": "",
        "image_url": "",
        "description": "Assorted bathroom air freshener pack of 3. Public product listings associate this number with the 30 g pack and list MRP ₹180. Verify the printed pack before sale; manufacturing and expiry dates are not supplied by the listing."
    }
}


def _known_barcode_result(code: str):
    item = KNOWN_BARCODE_PRODUCTS.get(code)
    if not item:
        return None
    return {"found": True, "source": "SmartDukaan barcode catalogue", "product": item}


def _http_json(url: str, headers: dict | None = None, timeout: int = 9):
    request_headers = {
        "User-Agent": "SmartDukaan/2.0 (barcode inventory lookup; contact: admin@smartdukaan.local)",
        "Accept": "application/json",
    }
    if headers:
        request_headers.update(headers)
    request = URLRequest(url, headers=request_headers)
    with urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8", errors="replace"))


def _category_from_text(value: str) -> str:
    value = (value or "").lower()
    if any(x in value for x in ["rice", "cereal", "grain", "atta", "flour"]): return "Chawal"
    if any(x in value for x in ["lentil", "pulse", "dal"]): return "Daal"
    if any(x in value for x in ["spice", "masala"]): return "Spices"
    if any(x in value for x in ["milk", "dairy", "cheese", "yogurt"]): return "Milk"
    if "oil" in value: return "Oil"
    if "sugar" in value or "sweetener" in value: return "Sugar"
    if any(x in value for x in ["snack", "biscuit", "cookie", "chocolate"]): return "Snacks"
    if any(x in value for x in ["clean", "detergent", "household", "freshener"]): return "Household Care"
    if any(x in value for x in ["beauty", "cosmetic", "skin", "hair", "soap"]): return "Personal Care"
    return "Other"


def _safe_catalog_date(value):
    if not isinstance(value, str):
        return ""
    match = re.search(r"(\d{4}-\d{2}-\d{2})", value)
    return match.group(1) if match else ""


def _normalize_catalog_product(raw: dict, barcode: str, source: str):
    """Map different public catalogue response shapes into SmartDukaan's product shape."""
    if not isinstance(raw, dict):
        return None
    name = (raw.get("product_name") or raw.get("product_name_en") or raw.get("name")
            or raw.get("title") or raw.get("productName") or raw.get("product_name_hi") or "")
    if isinstance(name, dict):
        name = name.get("en") or next(iter(name.values()), "")
    name = str(name).strip()
    if not name:
        return None
    brand = raw.get("brands") or raw.get("brand") or raw.get("manufacturer") or raw.get("company") or ""
    if isinstance(brand, list):
        brand = ", ".join(str(x) for x in brand)
    quantity = (raw.get("quantity") or raw.get("size") or raw.get("pack_size")
                or raw.get("net_quantity") or raw.get("weight") or "")
    categories = raw.get("categories") or raw.get("category") or raw.get("category_name") or ""
    if isinstance(categories, list):
        categories = ", ".join(str(x) for x in categories)
    mrp_value = raw.get("mrp") or raw.get("maximum_retail_price") or raw.get("max_retail_price") or 0
    try:
        mrp_value = float(re.sub(r"[^0-9.]", "", str(mrp_value)) or 0)
    except (TypeError, ValueError):
        mrp_value = 0
    image = (raw.get("image_url") or raw.get("image_front_url") or raw.get("image")
             or raw.get("thumbnail") or "")
    if isinstance(image, list):
        image = image[0] if image else ""
    mfg = raw.get("manufacturing_date") or raw.get("manufactured_on") or raw.get("mfg_date") or ""
    exp = raw.get("expiration_date") or raw.get("expiry_date") or raw.get("expires_on") or ""
    description = raw.get("generic_name") or raw.get("description") or categories or ""
    return {
        "name": name[:160],
        "category": _category_from_text(str(categories) + " " + str(name)),
        "brand": str(brand)[:120],
        "quantity": str(quantity)[:120],
        "product_code": barcode,
        "mrp": mrp_value,
        "manufacturing_date": _safe_catalog_date(mfg),
        "expiry_date": _safe_catalog_date(exp),
        "image_url": str(image),
        "description": str(description)[:2000],
        "catalog_source": source,
    }


def _try_open_facts(barcode: str, database: str):
    host = {
        "food": "world.openfoodfacts.org",
        "beauty": "world.openbeautyfacts.org",
        "pet": "world.openpetfoodfacts.org",
        "products": "world.openproductsfacts.org",
    }[database]
    fields = "code,product_name,product_name_en,brands,quantity,categories,manufacturing_date,expiration_date,image_url,image_front_url,generic_name"
    urls = [
        f"https://{host}/api/v3/product/{barcode}.json?fields={fields}",
        f"https://{host}/api/v2/product/{barcode}.json?fields={fields}",
    ]
    for url in urls:
        try:
            data = _http_json(url)
            candidate = data.get("product") if isinstance(data, dict) else None
            if candidate and data.get("status") in (1, "1", None):
                normalized = _normalize_catalog_product(candidate, barcode, f"Open {'Food' if database == 'food' else database.title()} Facts")
                if normalized:
                    return normalized
        except Exception:
            # One provider/version being unavailable must not block the next catalogue.
            continue
    return None


def _try_upcitemdb(barcode: str):
    # UPCitemdb's trial endpoint documents lookup for UPC/EAN/GTIN; free tier is rate-limited.
    try:
        data = _http_json(
            f"https://api.upcitemdb.com/prod/trial/lookup?upc={barcode}",
            headers={"Accept": "application/json"},
        )
        for item in (data.get("items") or []) if isinstance(data, dict) else []:
            normalized = _normalize_catalog_product(item, barcode, "UPCitemdb")
            if normalized:
                return normalized
    except Exception:
        pass
    return None


def _try_openmrp(barcode: str):
    # OpenMRP requires a free developer key; configure OPENMRP_API_KEY in backend/.env.
    api_key = os.getenv("OPENMRP_API_KEY", "").strip()
    if not api_key:
        # Read backend/.env directly so this works even when python-dotenv is not installed.
        env_file = Path(__file__).resolve().parents[1] / ".env"
        if env_file.exists():
            for line in env_file.read_text(encoding="utf-8").splitlines():
                stripped = line.strip()
                if stripped.startswith("OPENMRP_API_KEY="):
                    api_key = stripped.split("=", 1)[1].strip().strip("\"'")
                    break
    if not api_key:
        return None
    try:
        data = _http_json(
            f"https://api.openmrp.in/v1/product/{barcode}",
            headers={"X-Api-Key": api_key},
        )
        candidate = data.get("product", data) if isinstance(data, dict) else None
        if isinstance(candidate, dict):
            return _normalize_catalog_product(candidate, barcode, "OpenMRP India")
    except Exception:
        pass
    return None


@app.get("/api/barcode/lookup/{code}")
def lookup_external_barcode(code: str):
    """Try multiple independent catalogues, preferring Indian FMCG data."""
    clean_code = re.sub(r"\s+", "", code)
    if not clean_code.isdigit() or len(clean_code) not in (8, 12, 13, 14):
        raise HTTPException(status_code=400, detail="Enter a valid EAN/UPC barcode (8, 12, 13 or 14 digits).")

    known = _known_barcode_result(clean_code)
    if known:
        return known

    # OpenMRP has India-specific product names and MRP, but needs a free developer key.
    # UPCitemdb covers general retail goods. Open Facts family covers food/beauty/pet/general products.
    providers = [
        ("OpenMRP India", lambda: _try_openmrp(clean_code)),
        ("UPCitemdb", lambda: _try_upcitemdb(clean_code)),
        ("Open Food Facts", lambda: _try_open_facts(clean_code, "food")),
        ("Open Beauty Facts", lambda: _try_open_facts(clean_code, "beauty")),
        ("Open Pet Food Facts", lambda: _try_open_facts(clean_code, "pet")),
        ("Open Products Facts", lambda: _try_open_facts(clean_code, "products")),
    ]
    attempted = []
    for provider_name, lookup in providers:
        attempted.append(provider_name)
        item = lookup()
        if item:
            return {"found": True, "source": item.pop("catalog_source", provider_name), "product": item,
                    "providers_checked": attempted}

    return {
        "found": False,
        "source": "Multiple online catalogues",
        "barcode": clean_code,
        "providers_checked": attempted,
        "message": "No provider returned a matching product. The barcode may not yet be listed in public catalogues. Add an OPENMRP_API_KEY in backend/.env to enable India's OpenMRP catalogue, then restart the backend.",
    }


@app.post("/api/barcode/scan/{code}")
def scan_and_save_barcode(code: str, db: Session = Depends(get_db)):
    """Find a product and save it to inventory automatically if it is not already there."""
    clean_code = re.sub(r"\s+", "", code)
    if not clean_code or len(clean_code) > 80:
        raise HTTPException(status_code=400, detail="Invalid barcode")

    existing = db.query(Product).filter(Product.product_code == clean_code).first()
    if existing:
        return {"found": True, "saved": False, "already_exists": True, "product": existing}

    result = lookup_external_barcode(clean_code)
    if not result.get("found") or not result.get("product"):
        return {"found": False, "saved": False, "barcode": clean_code,
                "source": result.get("source"), "message": result.get("message", "Product details were not found.")}

    item = result["product"]
    name = (item.get("name") or "").strip()
    if not name:
        return {"found": False, "saved": False, "barcode": clean_code,
                "message": "The lookup result did not include a product name."}

    mrp = float(item.get("mrp") or 0)
    quantity = item.get("quantity") or ""
    details = item.get("description") or ""
    if quantity and quantity.lower() not in details.lower():
        details = f"{quantity} {details}".strip()
    product_data = {
        "name": name,
        "category": item.get("category") or "Other",
        "brand": item.get("brand") or "",
        "product_code": clean_code,
        "unit": "packet" if item.get("quantity") else "pcs",
        "mrp": mrp,
        "purchase_price": 0,
        "selling_price": mrp,
        "stock_quantity": 0,
        "min_stock": 5,
        "manufacturing_date": item.get("manufacturing_date") or None,
        "expiry_date": item.get("expiry_date") or None,
        "description": details
    }
    product = Product(**product_data)
    db.add(product)
    try:
        db.commit()
    except Exception:
        db.rollback()
        # Handle a second scan/request arriving at nearly the same time.
        existing = db.query(Product).filter(Product.product_code == clean_code).first()
        if existing:
            return {"found": True, "saved": False, "already_exists": True, "product": existing}
        raise HTTPException(status_code=409, detail="Could not save this barcode. Please try again.")
    db.refresh(product)
    return {"found": True, "saved": True, "already_exists": False, "source": result.get("source"), "product": product}





@app.post("/api/products/{product_id}/qr-code", response_model=ProductOut)
def generate_product_qr_code(product_id: int, db: Session = Depends(get_db)):
    """Assign a stable SmartDukaan code to products without a barcode for QR labels."""
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    if not product.product_code:
        candidate = f"SD-{product.id:06d}"
        existing = db.query(Product).filter(Product.product_code == candidate).first()
        if existing and existing.id != product.id:
            raise HTTPException(status_code=409, detail="Generated product code already exists. Please retry.")
        product.product_code = candidate
        db.commit()
        db.refresh(product)

    return product






def _ean13_check_digit(first_twelve: str) -> str:
    total = sum(int(d) * (1 if i % 2 == 0 else 3) for i, d in enumerate(first_twelve))
    return str((10 - total % 10) % 10)


def _new_loose_barcode(db: Session) -> str:
    import secrets
    for _ in range(100):
        first_twelve = "29" + "".join(str(secrets.randbelow(10)) for _ in range(10))
        code = first_twelve + _ean13_check_digit(first_twelve)
        if not db.query(LooseBarcodeProduct).filter(LooseBarcodeProduct.barcode == code).first():
            return code
    raise HTTPException(status_code=503, detail="Could not allocate a unique barcode. Please try again.")


@app.post("/api/loose-barcodes", status_code=201)
def create_loose_barcode(payload: LooseBarcodeCreate, db: Session = Depends(get_db)):
    record = LooseBarcodeProduct(
        barcode=_new_loose_barcode(db),
        name=payload.name.strip(),
        category=payload.category.strip(),
        unit=payload.unit,
        price_per_unit=round(float(payload.price_per_unit), 2),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return {
        "id": record.id, "barcode": record.barcode, "name": record.name,
        "category": record.category, "unit": record.unit,
        "price_per_unit": record.price_per_unit,
    }


@app.get("/api/loose-barcodes/{barcode}")
def get_loose_barcode(barcode: str, db: Session = Depends(get_db)):
    record = db.query(LooseBarcodeProduct).filter(LooseBarcodeProduct.barcode == barcode).first()
    if not record:
        raise HTTPException(status_code=404, detail="Loose-product barcode not found.")
    return {
        "id": record.id, "barcode": record.barcode, "name": record.name,
        "category": record.category, "unit": record.unit,
        "price_per_unit": record.price_per_unit,
    }


@app.post("/api/sales", status_code=201)
def create_sale(payload: SaleCreate, db: Session = Depends(get_db)):
    """Create a bill. Inventory products deduct stock; loose barcode lines are billed without inventory stock."""
    try:
        requested = {}
        for line in payload.items:
            if line.product_id is not None:
                requested[line.product_id] = requested.get(line.product_id, 0) + float(line.quantity)

        products = {}
        for product_id, quantity in requested.items():
            product = db.query(Product).filter(Product.id == product_id).first()
            if not product:
                raise HTTPException(status_code=404, detail=f"Product {product_id} was not found.")
            available = float(product.stock_quantity or 0)
            if quantity > available:
                raise HTTPException(
                    status_code=409,
                    detail=f"Insufficient stock for {product.name}. Available: {available:g} {product.unit}."
                )
            products[product_id] = product

        sale_lines = []
        subtotal = 0.0
        for line in payload.items:
            quantity = float(line.quantity)
            if line.product_id is not None:
                product = products[line.product_id]
                unit_price = float(product.selling_price or 0)
                line_total = round(unit_price * quantity, 2)
                sale_lines.append({
                    "product": product, "product_id": product.id,
                    "name": product.name, "code": product.product_code,
                    "unit": product.unit, "quantity": quantity,
                    "unit_price": unit_price, "line_total": line_total,
                    "deduct_stock": True,
                })
            elif line.loose_barcode:
                loose = db.query(LooseBarcodeProduct).filter(
                    LooseBarcodeProduct.barcode == line.loose_barcode
                ).first()
                if not loose:
                    raise HTTPException(status_code=404, detail=f"Loose barcode {line.loose_barcode} was not found.")
                unit_price = float(loose.price_per_unit or 0)
                line_total = round(unit_price * quantity, 2)
                sale_lines.append({
                    "product": None, "product_id": None,
                    "name": loose.name, "code": loose.barcode,
                    "unit": loose.unit, "quantity": quantity,
                    "unit_price": unit_price, "line_total": line_total,
                    "deduct_stock": False,
                })
            else:
                loose = line.loose_item
                unit_price = float(loose.price_per_unit)
                line_total = round(unit_price * quantity, 2)
                sale_lines.append({
                    "product": None, "product_id": None,
                    "name": loose.name, "code": loose.scanned_barcode or "LOOSE",
                    "unit": loose.unit, "quantity": quantity,
                    "unit_price": unit_price, "line_total": line_total,
                    "deduct_stock": False,
                })
            subtotal += line_total

        subtotal = round(subtotal, 2)
        discount_percent = round(float(payload.discount_percent or 0), 2)
        if discount_percent < 0 or discount_percent > 100:
            raise HTTPException(status_code=422, detail="Discount must be between 0% and 100%.")
        discount_amount = round(subtotal * discount_percent / 100, 2)
        total_amount = round(max(0, subtotal - discount_amount), 2)
        sale = Sale(
            customer_name=payload.customer_name.strip() or "Walk-in customer",
            subtotal=subtotal,
            discount_amount=discount_amount,
            discount_percent=discount_percent,
            total_amount=total_amount,
            status="PENDING_PAYMENT",
            payment_method="PAY LATER" if payload.pay_later else "PENDING",
        )
        db.add(sale)
        db.flush()
        sale.invoice_number = f"SD-{sale.id:06d}"

        for line in sale_lines:
            if line["deduct_stock"]:
                product = line["product"]
                product.stock_quantity = round(float(product.stock_quantity or 0) - line["quantity"], 3)
            db.add(SaleItem(
                sale_id=sale.id,
                product_id=line["product_id"],
                product_name=line["name"],
                product_code=line["code"],
                unit=line["unit"],
                quantity=line["quantity"],
                unit_price=line["unit_price"],
                line_total=line["line_total"],
            ))

        db.commit()
        db.refresh(sale)
        saved_items = db.query(SaleItem).filter(SaleItem.sale_id == sale.id).all()
        return {
            "id": sale.id,
            "invoice_number": sale.invoice_number,
            "customer_name": sale.customer_name,
            "subtotal": sale.subtotal,
            "discount_amount": sale.discount_amount,
            "discount_percent": sale.discount_percent,
            "total_amount": sale.total_amount,
            "status": sale.status,
            "payment_method": sale.payment_method,
            "created_at": sale.created_at,
            "items": [
                {
                    "product_id": item.product_id,
                    "product_name": item.product_name,
                    "product_code": item.product_code,
                    "unit": item.unit,
                    "quantity": item.quantity,
                    "unit_price": item.unit_price,
                    "line_total": item.line_total,
                }
                for item in saved_items
            ],
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


@app.get("/api/sales")
def list_sales(limit: int = Query(default=100, ge=1, le=500), db: Session = Depends(get_db)):
    sales = db.query(Sale).order_by(Sale.id.desc()).limit(limit).all()
    return [
        {
            "id": sale.id,
            "invoice_number": sale.invoice_number,
            "customer_name": sale.customer_name,
            "subtotal": sale.subtotal,
            "discount_amount": sale.discount_amount,
            "discount_percent": sale.discount_percent,
            "total_amount": sale.total_amount,
            "status": sale.status,
            "payment_method": sale.payment_method,
            "created_at": sale.created_at,
            "items_count": db.query(SaleItem).filter(SaleItem.sale_id == sale.id).count(),
        }
        for sale in sales
    ]


@app.get("/api/reports/sales")
def sales_report(
    start_date: str = Query(default="", max_length=10),
    end_date: str = Query(default="", max_length=10),
    db: Session = Depends(get_db),
):
    """Return sales analytics from saved bills; only paid invoices count as revenue."""
    from datetime import date

    try:
        start = date.fromisoformat(start_date) if start_date else None
        end = date.fromisoformat(end_date) if end_date else None
    except ValueError:
        raise HTTPException(status_code=422, detail="Dates must use YYYY-MM-DD format.")
    if start and end and start > end:
        raise HTTPException(status_code=422, detail="Start date cannot be after end date.")

    sales = db.query(Sale).order_by(Sale.created_at.asc(), Sale.id.asc()).all()
    if start:
        sales = [sale for sale in sales if sale.created_at and sale.created_at.date() >= start]
    if end:
        sales = [sale for sale in sales if sale.created_at and sale.created_at.date() <= end]

    paid = [sale for sale in sales if sale.status == "PAID"]
    pending = [sale for sale in sales if sale.status != "PAID"]
    daily = {}
    methods = {}
    products = {}
    for sale in paid:
        day = sale.created_at.date().isoformat() if sale.created_at else "Unknown"
        bucket = daily.setdefault(day, {"date": day, "bills": 0, "sales": 0.0})
        bucket["bills"] += 1
        bucket["sales"] += float(sale.total_amount or 0)
        method = (sale.payment_method or "OTHER").upper()
        methods[method] = methods.get(method, 0.0) + float(sale.total_amount or 0)
        for item in db.query(SaleItem).filter(SaleItem.sale_id == sale.id).all():
            key = item.product_name or "Unknown product"
            product = products.setdefault(key, {"name": key, "quantity": 0.0, "revenue": 0.0})
            product["quantity"] += float(item.quantity or 0)
            product["revenue"] += float(item.line_total or 0)

    total_sales = round(sum(float(s.total_amount or 0) for s in paid), 2)
    total_subtotal = round(sum(float(s.subtotal or 0) for s in paid), 2)
    total_discount = round(sum(float(s.discount_amount or 0) for s in paid), 2)
    return {
        "start_date": start.isoformat() if start else None,
        "end_date": end.isoformat() if end else None,
        "paid_bills": len(paid),
        "pending_bills": len(pending),
        "total_sales": total_sales,
        "subtotal": total_subtotal,
        "discount_total": total_discount,
        "average_bill": round(total_sales / len(paid), 2) if paid else 0,
        "daily_sales": [{**v, "sales": round(v["sales"], 2)} for _, v in sorted(daily.items())],
        "payment_methods": [{"method": k, "amount": round(v, 2)} for k, v in sorted(methods.items())],
        "top_products": sorted(
            [{**v, "quantity": round(v["quantity"], 3), "revenue": round(v["revenue"], 2)} for v in products.values()],
            key=lambda x: x["revenue"], reverse=True
        )[:10],
    }


@app.get("/api/sales/{sale_id}")
def get_sale(sale_id: int, db: Session = Depends(get_db)):
    sale = db.query(Sale).filter(Sale.id == sale_id).first()
    if not sale:
        raise HTTPException(status_code=404, detail="Bill not found.")
    items = db.query(SaleItem).filter(SaleItem.sale_id == sale.id).all()
    return {
        "id": sale.id,
        "invoice_number": sale.invoice_number,
        "customer_name": sale.customer_name,
        "subtotal": sale.subtotal,
        "discount_amount": sale.discount_amount,
        "discount_percent": sale.discount_percent,
        "total_amount": sale.total_amount,
        "status": sale.status,
        "payment_method": sale.payment_method,
        "created_at": sale.created_at,
        "items": [
            {
                "product_id": item.product_id,
                "product_name": item.product_name,
                "product_code": item.product_code,
                "unit": item.unit,
                "quantity": item.quantity,
                "unit_price": item.unit_price,
                "line_total": item.line_total,
            }
            for item in items
        ],
    }




@app.post("/api/sales/{sale_id}/payment", status_code=201)
def record_sale_payment(sale_id: int, payload: PaymentCreate, db: Session = Depends(get_db)):
    """Record a cash payment or manually confirmed UPI payment for a pending bill."""
    try:
        sale = db.query(Sale).filter(Sale.id == sale_id).first()
        if not sale:
            raise HTTPException(status_code=404, detail="Bill not found.")
        existing = db.query(Payment).filter(Payment.sale_id == sale_id).first()
        if existing or sale.status == "PAID":
            raise HTTPException(status_code=409, detail="This bill is already paid.")
        method = payload.method.upper()
        amount_due = round(float(sale.total_amount or 0), 2)

        if method == "CASH":
            received = round(float(payload.amount_received or 0), 2)
            if received < amount_due:
                raise HTTPException(status_code=422, detail="Cash received is less than the bill total.")
            change = round(received - amount_due, 2)
            reference = ""
            note = "Cash received and confirmed by shop owner."
        elif method == "UPI":
            if not payload.confirmed:
                raise HTTPException(status_code=422, detail="Confirm that the UPI payment was received before completing.")
            received = amount_due
            change = 0
            reference = payload.reference.strip()
            note = "UPI payment manually confirmed by shop owner."
        else:
            raise HTTPException(status_code=422, detail="Unsupported payment method.")

        payment = Payment(
            sale_id=sale.id,
            method=method,
            amount=amount_due,
            amount_received=received,
            change_amount=change,
            reference=reference,
            confirmation_note=note,
        )
        sale.status = "PAID"
        sale.payment_method = method
        db.add(payment)
        db.commit()
        db.refresh(payment)
        return {
            "id": payment.id,
            "sale_id": payment.sale_id,
            "invoice_number": sale.invoice_number,
            "method": payment.method,
            "amount": payment.amount,
            "amount_received": payment.amount_received,
            "change_amount": payment.change_amount,
            "reference": payment.reference,
            "confirmation_note": payment.confirmation_note,
            "created_at": payment.created_at,
            "sale_status": sale.status,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


@app.get("/api/payments")
def list_payments(limit: int = Query(default=100, ge=1, le=500), db: Session = Depends(get_db)):
    payments = db.query(Payment).order_by(Payment.id.desc()).limit(limit).all()
    return [
        {
            "id": payment.id,
            "sale_id": payment.sale_id,
            "invoice_number": db.query(Sale.invoice_number).filter(Sale.id == payment.sale_id).scalar(),
            "method": payment.method,
            "amount": payment.amount,
            "amount_received": payment.amount_received,
            "change_amount": payment.change_amount,
            "reference": payment.reference,
            "created_at": payment.created_at,
        }
        for payment in payments
    ]


# Wrap the complete ASGI app so CORS headers are also attached to error responses.
# This accepts the Vite localhost/127.0.0.1 development origins on any port.
fastapi_app = app
app = CORSMiddleware(
    app=fastapi_app,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_origin_regex=r"^https?://(localhost|127\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
