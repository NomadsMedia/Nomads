from fastapi import FastAPI, APIRouter, HTTPException, Header, Depends
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import math
import uuid
import random
import string
import jwt
import bcrypt
import httpx
import stripe
from pathlib import Path
from pydantic import BaseModel, EmailStr
from typing import List, Optional
from datetime import datetime, timezone, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGORITHM = os.environ.get('JWT_ALGORITHM', 'HS256')
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get('ACCESS_TOKEN_EXPIRE_MINUTES', 10080))
EMERGENT_SESSION_API = os.environ['EMERGENT_SESSION_API']
STRIPE_API_KEY = os.environ.get('STRIPE_API_KEY', '')
if STRIPE_API_KEY:
    stripe.api_key = STRIPE_API_KEY

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

FREE_CREDITS = 5.00  # USD granted on signup
REFERRER_BONUS = 2.00  # credited to the person who refers
REFEREE_BONUS = 2.00  # credited to the new user who redeems a code

# Fixed server-side credit packages (never trust client amounts)
CREDIT_PACKAGES = {
    "starter": {"amount": 5.0, "label": "Starter", "bonus": 0.0},
    "plus": {"amount": 10.0, "label": "Plus", "bonus": 1.0},
    "pro": {"amount": 20.0, "label": "Pro", "bonus": 3.0},
    "max": {"amount": 50.0, "label": "Max", "bonus": 10.0},
}

COUNTRIES = [
    {"code": "US", "name": "United States", "flag": "🇺🇸", "dial_code": "+1", "rate": 0.02},
    {"code": "GB", "name": "United Kingdom", "flag": "🇬🇧", "dial_code": "+44", "rate": 0.03},
    {"code": "IN", "name": "India", "flag": "🇮🇳", "dial_code": "+91", "rate": 0.015},
    {"code": "CA", "name": "Canada", "flag": "🇨🇦", "dial_code": "+1", "rate": 0.02},
    {"code": "AU", "name": "Australia", "flag": "🇦🇺", "dial_code": "+61", "rate": 0.04},
    {"code": "DE", "name": "Germany", "flag": "🇩🇪", "dial_code": "+49", "rate": 0.035},
    {"code": "FR", "name": "France", "flag": "🇫🇷", "dial_code": "+33", "rate": 0.035},
    {"code": "ES", "name": "Spain", "flag": "🇪🇸", "dial_code": "+34", "rate": 0.04},
    {"code": "IT", "name": "Italy", "flag": "🇮🇹", "dial_code": "+39", "rate": 0.045},
    {"code": "BR", "name": "Brazil", "flag": "🇧🇷", "dial_code": "+55", "rate": 0.06},
    {"code": "MX", "name": "Mexico", "flag": "🇲🇽", "dial_code": "+52", "rate": 0.05},
    {"code": "JP", "name": "Japan", "flag": "🇯🇵", "dial_code": "+81", "rate": 0.05},
    {"code": "CN", "name": "China", "flag": "🇨🇳", "dial_code": "+86", "rate": 0.025},
    {"code": "KR", "name": "South Korea", "flag": "🇰🇷", "dial_code": "+82", "rate": 0.04},
    {"code": "RU", "name": "Russia", "flag": "🇷🇺", "dial_code": "+7", "rate": 0.09},
    {"code": "ZA", "name": "South Africa", "flag": "🇿🇦", "dial_code": "+27", "rate": 0.11},
    {"code": "NG", "name": "Nigeria", "flag": "🇳🇬", "dial_code": "+234", "rate": 0.14},
    {"code": "ER", "name": "Eritrea", "flag": "🇪🇷", "dial_code": "+291", "rate": 0.12},
    {"code": "ET", "name": "Ethiopia", "flag": "🇪🇹", "dial_code": "+251", "rate": 0.15},
    {"code": "EG", "name": "Egypt", "flag": "🇪🇬", "dial_code": "+20", "rate": 0.16},
    {"code": "AE", "name": "United Arab Emirates", "flag": "🇦🇪", "dial_code": "+971", "rate": 0.19},
    {"code": "SA", "name": "Saudi Arabia", "flag": "🇸🇦", "dial_code": "+966", "rate": 0.18},
    {"code": "PK", "name": "Pakistan", "flag": "🇵🇰", "dial_code": "+92", "rate": 0.13},
    {"code": "BD", "name": "Bangladesh", "flag": "🇧🇩", "dial_code": "+880", "rate": 0.12},
    {"code": "PH", "name": "Philippines", "flag": "🇵🇭", "dial_code": "+63", "rate": 0.17},
    {"code": "ID", "name": "Indonesia", "flag": "🇮🇩", "dial_code": "+62", "rate": 0.10},
    {"code": "TR", "name": "Turkey", "flag": "🇹🇷", "dial_code": "+90", "rate": 0.08},
    {"code": "NL", "name": "Netherlands", "flag": "🇳🇱", "dial_code": "+31", "rate": 0.03},
    {"code": "SE", "name": "Sweden", "flag": "🇸🇪", "dial_code": "+46", "rate": 0.035},
    {"code": "CH", "name": "Switzerland", "flag": "🇨🇭", "dial_code": "+41", "rate": 0.05},
    {"code": "SG", "name": "Singapore", "flag": "🇸🇬", "dial_code": "+65", "rate": 0.03},
    {"code": "NZ", "name": "New Zealand", "flag": "🇳🇿", "dial_code": "+64", "rate": 0.045},
]
RATE_BY_CODE = {c["code"]: c for c in COUNTRIES}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------------------------- Models ----------------------------
class RegisterBody(BaseModel):
    name: str
    email: EmailStr
    password: str
    referral_code: Optional[str] = None


class RedeemBody(BaseModel):
    code: str


class LoginBody(BaseModel):
    email: EmailStr
    password: str


class GoogleBody(BaseModel):
    session_id: str


class ContactBody(BaseModel):
    name: str
    number: str
    country_code: Optional[str] = None
    avatar: Optional[str] = None


class CallStartBody(BaseModel):
    number: str
    name: Optional[str] = None
    country_code: str


class CallEndBody(BaseModel):
    call_id: str
    duration_seconds: int
    status: str = "completed"


class CheckoutBody(BaseModel):
    package_id: str
    origin_url: str


# ---------------------------- Auth helpers ----------------------------
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def public_user(user: dict) -> dict:
    return {
        "user_id": user["user_id"],
        "name": user.get("name"),
        "email": user.get("email"),
        "picture": user.get("picture"),
        "provider": user.get("provider"),
        "wallet_balance": round(user.get("wallet_balance", 0.0), 4),
        "first_call_used": user.get("first_call_used", False),
        "referral_code": user.get("referral_code"),
        "referral_count": user.get("referral_count", 0),
        "referral_earnings": round(user.get("referral_earnings", 0.0), 2),
        "referred_by": user.get("referred_by"),
    }


def gen_code() -> str:
    return "".join(random.choices(string.ascii_uppercase + string.digits, k=6))


async def unique_referral_code() -> str:
    for _ in range(10):
        c = gen_code()
        if not await db.users.find_one({"referral_code": c}):
            return c
    return gen_code()


async def redeem_referral(user: dict, code: str) -> float:
    code = code.strip().upper()
    if user.get("referred_by"):
        raise HTTPException(status_code=400, detail="A referral code was already applied.")
    referrer = await db.users.find_one({"referral_code": code})
    if not referrer or referrer["user_id"] == user["user_id"]:
        raise HTTPException(status_code=400, detail="Invalid referral code")
    new_balance = round(user.get("wallet_balance", 0.0) + REFEREE_BONUS, 4)
    await db.users.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"referred_by": referrer["user_id"], "wallet_balance": new_balance}},
    )
    await db.users.update_one(
        {"user_id": referrer["user_id"]},
        {"$inc": {"wallet_balance": REFERRER_BONUS, "referral_count": 1, "referral_earnings": REFERRER_BONUS}},
    )
    return new_balance



async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------------------------- Routes ----------------------------
@api_router.get("/")
async def root():
    return {"message": "Nomads API"}


@api_router.post("/auth/register")
async def register(body: RegisterBody):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user = {
        "user_id": f"user_{uuid.uuid4().hex[:12]}",
        "name": body.name,
        "email": body.email.lower(),
        "hashed_password": hash_password(body.password),
        "provider": "local",
        "picture": None,
        "wallet_balance": FREE_CREDITS,
        "first_call_used": False,
        "referral_code": await unique_referral_code(),
        "referred_by": None,
        "referral_count": 0,
        "referral_earnings": 0.0,
        "created_at": now_iso(),
    }
    await db.users.insert_one(user)
    if body.referral_code:
        try:
            await redeem_referral(user, body.referral_code)
            user = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
        except HTTPException:
            pass
    token = create_token(user["user_id"])
    return {"access_token": token, "user": public_user(user)}


@api_router.post("/auth/login")
async def login(body: LoginBody):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or user.get("provider") != "local":
        raise HTTPException(status_code=400, detail="Invalid credentials")
    if not verify_password(body.password, user.get("hashed_password", "")):
        raise HTTPException(status_code=400, detail="Invalid credentials")
    token = create_token(user["user_id"])
    return {"access_token": token, "user": public_user(user)}


@api_router.post("/auth/google")
async def google_auth(body: GoogleBody):
    async with httpx.AsyncClient(timeout=15) as hc:
        resp = await hc.get(EMERGENT_SESSION_API, headers={"X-Session-ID": body.session_id})
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid Google session")
    data = resp.json()
    email = data["email"].lower()
    user = await db.users.find_one({"email": email})
    if not user:
        user = {
            "user_id": f"user_{uuid.uuid4().hex[:12]}",
            "name": data.get("name"),
            "email": email,
            "hashed_password": None,
            "provider": "google",
            "picture": data.get("picture"),
            "wallet_balance": FREE_CREDITS,
            "first_call_used": False,
            "referral_code": await unique_referral_code(),
            "referred_by": None,
            "referral_count": 0,
            "referral_earnings": 0.0,
            "created_at": now_iso(),
        }
        await db.users.insert_one(user)
    token = create_token(user["user_id"])
    return {"access_token": token, "user": public_user(user)}


@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    if not user.get("referral_code"):
        code = await unique_referral_code()
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"referral_code": code}})
        user["referral_code"] = code
    return {"user": public_user(user)}


@api_router.get("/referral")
async def referral_info(user: dict = Depends(get_current_user)):
    if not user.get("referral_code"):
        code = await unique_referral_code()
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"referral_code": code}})
        user["referral_code"] = code
    return {
        "code": user["referral_code"],
        "count": user.get("referral_count", 0),
        "earnings": round(user.get("referral_earnings", 0.0), 2),
        "referred_by": bool(user.get("referred_by")),
        "referrer_bonus": REFERRER_BONUS,
        "referee_bonus": REFEREE_BONUS,
    }


@api_router.post("/referral/redeem")
async def referral_redeem(body: RedeemBody, user: dict = Depends(get_current_user)):
    new_balance = await redeem_referral(user, body.code)
    return {"balance": round(new_balance, 4), "bonus": REFEREE_BONUS}



@api_router.post("/auth/logout")
async def logout(user: dict = Depends(get_current_user)):
    return {"message": "logged out"}


# ---- Rates ----
@api_router.get("/rates")
async def get_rates():
    return {"countries": COUNTRIES}


# ---- Wallet ----
@api_router.get("/wallet")
async def get_wallet(user: dict = Depends(get_current_user)):
    return {"balance": round(user.get("wallet_balance", 0.0), 4)}


@api_router.get("/packages")
async def get_packages():
    return {"packages": [
        {"id": k, "amount": v["amount"], "label": v["label"], "bonus": v["bonus"],
         "credits": round(v["amount"] + v["bonus"], 2)}
        for k, v in CREDIT_PACKAGES.items()
    ]}


# ---- Contacts ----
@api_router.get("/contacts")
async def list_contacts(user: dict = Depends(get_current_user)):
    contacts = await db.contacts.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(1000)
    contacts.sort(key=lambda c: c.get("name", "").lower())
    return {"contacts": contacts}


@api_router.post("/contacts")
async def add_contact(body: ContactBody, user: dict = Depends(get_current_user)):
    contact = {
        "id": str(uuid.uuid4()),
        "user_id": user["user_id"],
        "name": body.name,
        "number": body.number,
        "country_code": body.country_code,
        "avatar": body.avatar,
        "created_at": now_iso(),
    }
    await db.contacts.insert_one(contact)
    contact.pop("_id", None)
    return {"contact": contact}


@api_router.delete("/contacts/{contact_id}")
async def delete_contact(contact_id: str, user: dict = Depends(get_current_user)):
    await db.contacts.delete_one({"id": contact_id, "user_id": user["user_id"]})
    return {"message": "deleted"}


# ---- Calls ----
@api_router.get("/calls")
async def list_calls(user: dict = Depends(get_current_user)):
    calls = await db.calls.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {"calls": calls}


@api_router.post("/calls/start")
async def start_call(body: CallStartBody, user: dict = Depends(get_current_user)):
    if user.get("wallet_balance", 0.0) <= 0 and user.get("first_call_used", False):
        raise HTTPException(status_code=402, detail="Insufficient balance. Please add credits.")
    country = RATE_BY_CODE.get(body.country_code)
    rate = country["rate"] if country else 0.05
    call = {
        "id": str(uuid.uuid4()),
        "user_id": user["user_id"],
        "number": body.number,
        "name": body.name,
        "country_code": body.country_code,
        "country_name": country["name"] if country else "Unknown",
        "flag": country["flag"] if country else "🏳️",
        "rate": rate,
        "direction": "outgoing",
        "status": "active",
        "duration_seconds": 0,
        "cost": 0.0,
        "created_at": now_iso(),
    }
    await db.calls.insert_one(call)
    call.pop("_id", None)
    return {"call": call, "balance": round(user.get("wallet_balance", 0.0), 4)}


@api_router.post("/calls/end")
async def end_call(body: CallEndBody, user: dict = Depends(get_current_user)):
    call = await db.calls.find_one({"id": body.call_id, "user_id": user["user_id"]}, {"_id": 0})
    if not call:
        raise HTTPException(status_code=404, detail="Call not found")
    minutes = math.ceil(body.duration_seconds / 60) if body.duration_seconds > 0 else 0
    cost = round(minutes * call.get("rate", 0.0), 4)
    first_free = False
    if not user.get("first_call_used", False) and body.status == "completed" and body.duration_seconds > 0:
        first_free = True
        cost = 0.0
    balance = user.get("wallet_balance", 0.0)
    new_balance = round(max(0.0, balance - cost), 4)
    user_update = {"wallet_balance": new_balance}
    if first_free:
        user_update["first_call_used"] = True
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": user_update})
    await db.calls.update_one(
        {"id": body.call_id, "user_id": user["user_id"]},
        {"$set": {
            "status": body.status,
            "duration_seconds": body.duration_seconds,
            "cost": cost,
            "free": first_free,
            "ended_at": now_iso(),
        }},
    )
    call.update({"status": body.status, "duration_seconds": body.duration_seconds, "cost": cost, "free": first_free})
    return {"call": call, "balance": new_balance, "cost": cost, "first_free": first_free}


# ---- Payments (Stripe Checkout, browser-based; supports Google Pay) ----
@api_router.post("/payments/checkout")
async def create_checkout(body: CheckoutBody, user: dict = Depends(get_current_user)):
    if not STRIPE_API_KEY:
        raise HTTPException(status_code=503, detail="Payments not configured. Add a Stripe key.")
    pkg = CREDIT_PACKAGES.get(body.package_id)
    if not pkg:
        raise HTTPException(status_code=400, detail="Invalid package")
    credited_amount = round(pkg["amount"] + pkg["bonus"], 2)
    origin = body.origin_url.rstrip("/")

    def build_session(methods):
        return stripe.checkout.Session.create(
            mode="payment",
            line_items=[{
                "price_data": {
                    "currency": "eur",
                    "product_data": {"name": f"EriNomadsChat {pkg['label']} — €{credited_amount:.2f} credits"},
                    "unit_amount": int(pkg["amount"] * 100),
                },
                "quantity": 1,
            }],
            payment_method_types=methods,
            success_url=f"{origin}/wallet?session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{origin}/wallet",
            metadata={
                "user_id": user["user_id"],
                "package_id": body.package_id,
                "credited_amount": str(credited_amount),
            },
        )

    try:
        session = build_session(["card", "ideal", "paypal"])
    except Exception:
        # iDEAL / PayPal may not be activated on the Stripe account yet — fall back to cards.
        try:
            session = build_session(["card"])
        except Exception as e:
            raise HTTPException(status_code=400, detail=str(e))
    await db.payments.insert_one({
        "session_id": session.id,
        "user_id": user["user_id"],
        "package_id": body.package_id,
        "amount": credited_amount,
        "payment_status": "initiated",
        "credited": False,
        "created_at": now_iso(),
    })
    return {"url": session.url, "session_id": session.id}


@api_router.get("/payments/status/{session_id}")
async def payment_status(session_id: str, user: dict = Depends(get_current_user)):
    if not STRIPE_API_KEY:
        raise HTTPException(status_code=503, detail="Payments not configured.")
    record = await db.payments.find_one({"session_id": session_id, "user_id": user["user_id"]}, {"_id": 0})
    if not record:
        raise HTTPException(status_code=404, detail="Payment not found")
    try:
        session = stripe.checkout.Session.retrieve(session_id)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    paid = session.get("payment_status") == "paid"
    if paid and not record["credited"]:
        current = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
        new_balance = round(current.get("wallet_balance", 0.0) + record["amount"], 4)
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"wallet_balance": new_balance}})
        await db.payments.update_one({"session_id": session_id}, {"$set": {"credited": True, "payment_status": "paid"}})
    balance = (await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})).get("wallet_balance", 0.0)
    return {"payment_status": session.get("payment_status"), "balance": round(balance, 4)}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.calls.create_index("user_id")
    await db.contacts.create_index("user_id")
    await db.payments.create_index("session_id")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
