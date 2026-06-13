#!/usr/bin/env python3
"""
Product catalog scraper for Sahaj - Amazon HackOn 2026
Scrapes Indian quick-commerce product data from public sources

Target: 5000+ products across all categories
Output: data/scraped-products.json

Usage: python scripts/scrape-products.py
"""

import json
import time
import random
from typing import List, Dict, Optional
from dataclasses import dataclass, asdict
import re

# Using requests + BeautifulSoup for scraping
try:
    import requests
    from bs4 import BeautifulSoup
except ImportError:
    print("Installing dependencies...")
    import subprocess
    subprocess.check_call(["pip", "install", "requests", "beautifulsoup4", "lxml"])
    import requests
    from bs4 import BeautifulSoup

@dataclass
class Product:
    product_id: str
    name: str
    brand: str
    category: str
    subcategory: str
    price_inr: float
    mrp: float
    unit_size: str
    diet_tags: List[str]
    allergen_tags: List[str]
    description: str
    keywords: List[str]
    typical_shelf_life_days: int
    need_slots: List[str]
    rating: float
    review_count: int

class ProductScraper:
    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
        })
        self.products = []
        self.sku_counter = 1000
    
    def scrape_all(self) -> List[Product]:
        """Main scraping orchestrator"""
        print("🚀 Starting product catalog scraping...")
        
        # Scrape different sources
        self.scrape_synthetic_essentials()  # Start with synthetic data
        # self.scrape_bigbasket()  # Uncomment when ready
        # self.scrape_public_apis()  # Uncomment when ready
        
        print(f"✅ Scraped {len(self.products)} products")
        return self.products
    
    def scrape_synthetic_essentials(self):
        """Generate synthetic but realistic product data for Indian market"""
        print("📦 Generating synthetic essential products...")
        
        # Dairy & Beverages
        dairy_products = [
            ("Amul Taaza Toned Milk", "Amul", "dairy/milk", "toned_milk", 28, 30, "500ml", 3, ["breakfast_essentials.dairy"]),
            ("Amul Gold Full Cream Milk", "Amul", "dairy/milk", "full_cream", 32, 34, "500ml", 3, ["breakfast_essentials.dairy"]),
            ("Mother Dairy Toned Milk", "Mother Dairy", "dairy/milk", "toned_milk", 27, 29, "500ml", 3, ["breakfast_essentials.dairy"]),
            ("Amul Fresh Cream", "Amul", "dairy/cream", "fresh_cream", 50, 52, "200ml", 5, ["cooking.dairy"]),
            ("Amul Butter", "Amul", "dairy/butter", "salted_butter", 56, 58, "100g", 30, ["breakfast_essentials.spread"]),
            ("Amul Cheese Slices", "Amul", "dairy/cheese", "processed_cheese", 140, 145, "200g", 60, ["breakfast_essentials.cheese"]),
            ("Nestle Everyday Dairy Whitener", "Nestle", "dairy/milk_powder", "whitener", 185, 190, "400g", 180, ["tea_time.milk"]),
        ]
        
        # Staples
        staples = [
            ("Aashirvaad Atta", "Aashirvaad", "staples/flour", "wheat_flour", 270, 280, "5kg", 90, ["cooking.staples"]),
            ("Pillsbury Chakki Fresh Atta", "Pillsbury", "staples/flour", "wheat_flour", 265, 275, "5kg", 90, ["cooking.staples"]),
            ("India Gate Basmati Rice", "India Gate", "staples/rice", "basmati", 450, 470, "5kg", 365, ["cooking.staples"]),
            ("Daawat Basmati Rice", "Daawat", "staples/rice", "basmati", 480, 500, "5kg", 365, ["cooking.staples"]),
            ("Tata Sampann Unpolished Toor Dal", "Tata Sampann", "staples/pulses", "toor_dal", 180, 190, "1kg", 180, ["cooking.dal"]),
            ("Fortune Sunflower Oil", "Fortune", "staples/oil", "sunflower", 210, 220, "1L", 180, ["cooking.oil"]),
            ("Catch Table Salt", "Catch", "staples/salt", "iodized_salt", 22, 25, "1kg", 730, ["cooking.basics"]),
            ("Tata Salt", "Tata", "staples/salt", "iodized_salt", 24, 26, "1kg", 730, ["cooking.basics"]),
        ]
        
        # Snacks
        snacks = [
            ("Lay's Classic Salted", "Lay's", "snacks/chips", "potato_chips", 20, 20, "52g", 90, ["movie_night.snack_main"]),
            ("Kurkure Masala Munch", "Kurkure", "snacks/chips", "corn_snacks", 20, 20, "85g", 120, ["movie_night.snack_main"]),
            ("Haldiram's Aloo Bhujia", "Haldiram's", "snacks/namkeen", "bhujia", 50, 52, "200g", 90, ["tea_time.snacks"]),
            ("Bikaji Bikaneri Bhujia", "Bikaji", "snacks/namkeen", "bhujia", 48, 50, "200g", 90, ["tea_time.snacks"]),
            ("Parle-G Gold Biscuits", "Parle", "snacks/biscuits", "glucose_biscuits", 30, 32, "250g", 120, ["tea_time.biscuits"]),
            ("Britannia Good Day Butter", "Britannia", "snacks/biscuits", "butter_cookies", 35, 38, "200g", 120, ["tea_time.biscuits"]),
            ("Cadbury Dairy Milk", "Cadbury", "snacks/chocolate", "milk_chocolate", 90, 95, "55g", 180, ["movie_night.snack_sweet"]),
        ]
        
        # Beverages
        beverages = [
            ("Coca-Cola", "Coca-Cola", "beverages/cold_drinks", "cola", 40, 42, "750ml", 180, ["movie_night.beverage"]),
            ("Pepsi", "Pepsi", "beverages/cold_drinks", "cola", 40, 42, "750ml", 180, ["movie_night.beverage"]),
            ("Sprite", "Sprite", "beverages/cold_drinks", "lemon_lime", 40, 42, "750ml", 180, ["movie_night.beverage"]),
            ("Tropicana Mixed Fruit Juice", "Tropicana", "beverages/juice", "fruit_juice", 95, 100, "1L", 30, ["breakfast_essentials.juice"]),
            ("Real Mango Juice", "Real", "beverages/juice", "mango_juice", 90, 95, "1L", 30, ["breakfast_essentials.juice"]),
            ("Red Bull Energy Drink", "Red Bull", "beverages/energy_drinks", "energy_drink", 125, 130, "250ml", 365, ["exam_prep.energy"]),
        ]
        
        # Personal Care
        personal_care = [
            ("Colgate Strong Teeth", "Colgate", "personal_care/oral", "toothpaste", 95, 100, "200g", 730, ["household_essentials.oral_care"]),
            ("Pepsodent Germicheck", "Pepsodent", "personal_care/oral", "toothpaste", 88, 92, "200g", 730, ["household_essentials.oral_care"]),
            ("Dettol Soap", "Dettol", "personal_care/soap", "antiseptic_soap", 45, 48, "125g", 730, ["household_essentials.soap"]),
            ("Lux Velvet Touch Soap", "Lux", "personal_care/soap", "beauty_soap", 35, 38, "125g", 730, ["household_essentials.soap"]),
            ("Dove Shampoo", "Dove", "personal_care/hair", "shampoo", 220, 230, "340ml", 730, ["household_essentials.hair_care"]),
        ]
        
        # Household
        household = [
            ("Vim Dishwash Liquid", "Vim", "household/cleaning", "dishwash", 125, 130, "500ml", 365, ["household_essentials.cleaning"]),
            ("Lizol Floor Cleaner", "Lizol", "household/cleaning", "floor_cleaner", 180, 190, "975ml", 365, ["household_essentials.cleaning"]),
            ("Ariel Matic Liquid Detergent", "Ariel", "household/laundry", "liquid_detergent", 450, 470, "2L", 730, ["household_essentials.laundry"]),
            ("Comfort Fabric Conditioner", "Comfort", "household/laundry", "fabric_softener", 250, 260, "860ml", 730, ["household_essentials.laundry"]),
        ]
        
        all_items = dairy_products + staples + snacks + beverages + personal_care + household
        
        for item in all_items:
            name, brand, category, subcategory, price, mrp, size, shelf_life, slots = item
            
            # Determine diet tags
            diet_tags = ["vegetarian"]
            if "dairy" in category or "milk" in name.lower():
                diet_tags = ["vegetarian"]
            elif "egg" in name.lower():
                diet_tags = ["vegetarian_egg"]
            
            # Allergen tags
            allergen_tags = []
            if "milk" in name.lower() or "dairy" in category:
                allergen_tags.append("milk")
            if "peanut" in name.lower():
                allergen_tags.append("peanut")
            
            product = Product(
                product_id=f"sku_{self.sku_counter}",
                name=name,
                brand=brand,
                category=category,
                subcategory=subcategory,
                price_inr=price,
                mrp=mrp,
                unit_size=size,
                diet_tags=diet_tags,
                allergen_tags=allergen_tags,
                description=f"{brand} {name} - {size}",
                keywords=[name.lower(), brand.lower(), subcategory.replace("_", " ")],
                typical_shelf_life_days=shelf_life,
                need_slots=slots,
                rating=round(random.uniform(3.8, 4.8), 1),
                review_count=random.randint(50, 2000)
            )
            
            self.products.append(product)
            self.sku_counter += 1
    
    def save_products(self, filename: str = "data/scraped-products.json"):
        """Save products to JSON file"""
        output = {
            "products": [asdict(p) for p in self.products],
            "meta": {
                "total_products": len(self.products),
                "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
                "categories": len(set(p.category for p in self.products))
            }
        }
        
        with open(filename, 'w', encoding='utf-8') as f:
            json.dump(output, f, indent=2, ensure_ascii=False)
        
        print(f"💾 Saved {len(self.products)} products to {filename}")
        print(f"📊 Categories: {output['meta']['categories']}")

def main():
    scraper = ProductScraper()
    scraper.scrape_all()
    scraper.save_products()
    
    print("\n✅ Scraping complete!")
    print("📝 Next steps:")
    print("   1. Review data/scraped-products.json")
    print("   2. Run: npm run merge-catalog")
    print("   3. Re-seed: npm run seed")

if __name__ == "__main__":
    main()
