from fastapi import APIRouter

from app.api.v1.routes import (
    assist,
    auth,
    catalog,
    health,
    i18n,
    images,
    kits,
    listings,
    ministry,
    passports,
    price_advice,
    pricing,
    products,
    public,
    reels,
    search,
    studio,
    verification,
    voice,
)

api_router = APIRouter()

api_router.include_router(health.router)
api_router.include_router(i18n.router)
api_router.include_router(auth.router)
api_router.include_router(products.router)
api_router.include_router(catalog.router)
api_router.include_router(listings.router)
api_router.include_router(images.router)
api_router.include_router(pricing.router)
api_router.include_router(passports.router)
api_router.include_router(search.router)
api_router.include_router(verification.router)
api_router.include_router(ministry.router)

# Haath-Katha
api_router.include_router(kits.router)
api_router.include_router(price_advice.router)
api_router.include_router(voice.router)
api_router.include_router(assist.router)
api_router.include_router(reels.router)
api_router.include_router(studio.router)
api_router.include_router(public.router)
api_router.include_router(public.links)
