#!/usr/bin/env python3
"""
Convert BigBasket CSV to Sahaj product format
"""
import csv
import json
import random
import re

def clean_price(price_str):
    """Extract numeric price"""
    if not price_str:
        return 0
    match = re.search(r'[\d.]+', str(price_str))
    return float(match.group()) if match else 0

def extract_diet_tags(product_name, description, category):
    """Infer diet tags from product info"""
    text = f"{product_name} {description} {category}".lower()
    tags = ["vegetarian"]  # Default
    
    if any(word in text for word in ["egg", "omelette"]):
        tags = ["eggetarian"]
    elif any(word in text for word in ["chicken", "mutton", "fish", "meat", "prawn", "seafood"]):
        tags = ["non_vegetarian"]
    elif any(word in text for word in ["jain", "no onion", "no garlic"]):
        tags = ["jain", "vegetarian"]
    elif any(word in text for word in ["vegan", "plant-based"]):
        tags = ["vegan", "vegetarian"]
    
    return tags

def extract_allergens(product_name, description):
    """Extract allergen information"""
    text = f"{product_name} {description}".lower()
    allergens = []
    
    if "peanut" in text or "groundnut" in text:
        allergens.append("peanut")
    if "milk" in text or "dairy" in text or "paneer" in text or "cheese" in text:
        allergens.append("milk")
    if "soy" in text or "soya" in text:
        allergens.append("soy")
    if "gluten" in text or "wheat" in text:
        allergens.append("gluten")
    
    return allergens

def category_to_need_slot(category, sub_category):
    """Map BigBasket categories to mission need slots"""
    cat = category.lower().replace('&', '').replace(',', '').strip()
    sub = sub_category.lower() if sub_category else ""
    
    slots = []
    
    # Snacks & Branded Foods - map to multiple occasions
    if "snack" in cat or "branded" in cat:
        if "chips" in sub or "namkeen" in sub or "frozen" in sub:
            slots = ["movie_night.snack_main", "house_party.snack_main", 
                    "birthday_celebration.snacks", "exam_week.snack_main"]
        elif "chocolate" in sub or "candy" in sub or "candies" in sub:
            slots = ["movie_night.dessert", "house_party.dessert", "movie_night.snack_secondary"]
        elif "biscuit" in sub or "cookie" in sub:
            slots = ["house_party.snack_secondary", "exam_week.snack_main", "movie_night.snack_secondary"]
        else:
            slots = ["movie_night.snack_main", "house_party.snack_main"]
    
    # Beverages
    elif "beverage" in cat or "drinks" in cat:
        if "juice" in sub or "cold" in sub or "soda" in sub:
            slots = ["movie_night.beverage", "house_party.beverage",
                    "birthday_celebration.beverages", "breakfast_essentials.beverage_hot"]
        elif "tea" in sub or "coffee" in sub:
            slots = ["breakfast_essentials.beverage_hot", "exam_week.beverage_hot"]
        else:
            slots = ["movie_night.beverage", "house_party.beverage"]
    
    # Kitchen, Garden & Pets (groceries)
    elif "kitchen" in cat or "staples" in cat or "foodgrains" in cat:
        if "rice" in sub or "flour" in sub or "dal" in sub:
            slots = ["guest_dinner.staple_main", "restock.items"]
        elif "oil" in sub:
            slots = ["guest_dinner.staple_main"]
        elif "spice" in sub:
            slots = ["guest_dinner.vegetable"]
        else:
            slots = ["guest_dinner.staple_main"]
    
    # Eggs, Meat & Fish
    elif "egg" in cat or "meat" in cat or "fish" in cat:
        if "egg" in sub:
            slots = ["breakfast_essentials.bread_or_base"]
        else:
            slots = ["guest_dinner.vegetable"]
    
    # Cleaning & Household
    elif "cleaning" in cat or "household" in cat:
        if "tissue" in sub or "napkin" in sub:
            slots = ["movie_night.disposables", "house_party.disposables", 
                    "birthday_celebration.disposables", "fever_care.tissues"]
        elif "detergent" in sub or "cleaner" in sub:
            slots = ["restock.items"]
        else:
            slots = ["house_party.disposables"]
    
    # Beauty & Hygiene
    elif "beauty" in cat or "hygiene" in cat:
        if "baby" in sub:
            slots = ["restock.items"]
        elif "soap" in sub or "shampoo" in sub:
            slots = ["restock.items"]
        else:
            slots = ["fever_care.sanitizer"]
    
    # Bakery, Cakes & Dairy
    elif "bakery" in cat or "cakes" in cat:
        if "cake" in sub:
            slots = ["birthday_celebration.cake"]
        elif "bread" in sub or "pav" in sub:
            slots = ["breakfast_essentials.bread_or_base"]
        else:
            slots = ["breakfast_essentials.bread_or_base"]
    
    # Default fallback
    if not slots:
        slots = ["restock.items"]
    
    return slots

def estimate_shelf_life(category, sub_category):
    """Estimate shelf life in days"""
    if "beverages" in category.lower() or "drinks" in sub_category.lower():
        return 180
    elif "snacks" in category.lower() or "biscuits" in sub_category.lower():
        return 120
    elif "cleaning" in category.lower():
        return 365
    elif "beauty" in category.lower() or "hygiene" in category.lower():
        return 730
    else:
        return 180

# Read BigBasket CSV
products = []
sku_id = 10000

print("🔄 Converting BigBasket data to Sahaj format...")

with open("BigBasket Products.csv", "r", encoding="utf-8") as f:
    reader = csv.DictReader(f)
    
    for i, row in enumerate(reader):
        if i >= 2000:  # Limit to 2000 products for faster processing
            break
        
        try:
            sale_price = clean_price(row.get("sale_price", 0))
            market_price = clean_price(row.get("market_price", 0))
            
            if sale_price == 0:
                continue
            
            product = {
                "product_id": f"sku_{sku_id}",
                "name": row["product"].strip(),
                "brand": row.get("brand", "Unknown").strip(),
                "category": row["category"].lower().replace(" ", "_").replace(",", ""),
                "subcategory": row.get("sub_category", "misc").lower().replace(" ", "_"),
                "price_inr": sale_price,
                "mrp": market_price if market_price > 0 else sale_price,
                "unit_size": row.get("type", "1 unit").strip() if row.get("type") else "1 unit",
                "diet_tags": extract_diet_tags(row["product"], row.get("description", ""), row["category"]),
                "allergen_tags": extract_allergens(row["product"], row.get("description", "")),
                "description": row.get("description", "")[:200].strip(),
                "keywords": [row["product"].lower(), row.get("brand", "").lower(), row.get("sub_category", "").lower()],
                "typical_shelf_life_days": estimate_shelf_life(row["category"], row.get("sub_category", "")),
                "need_slots": category_to_need_slot(row["category"], row.get("sub_category", "")),
                "rating": float(row.get("rating", 4.0)) if row.get("rating") else 4.0,
                "review_count": random.randint(50, 2000),
                "stock_at_store": random.randint(10, 200)
            }
            
            products.append(product)
            sku_id += 1
            
            if (i + 1) % 500 == 0:
                print(f"  Processed {i + 1} products...")
        
        except Exception as e:
            print(f"  Skipping row {i}: {e}")
            continue

# Save to JSON
output = {
    "products": products,
    "meta": {
        "total_products": len(products),
        "source": "BigBasket CSV",
        "categories": len(set(p["category"] for p in products)),
        "brands": len(set(p["brand"] for p in products))
    }
}

with open("data/bigbasket-converted.json", "w", encoding="utf-8") as f:
    json.dump(output, f, indent=2, ensure_ascii=False)

print(f"\n✅ Converted {len(products)} products")
print(f"📊 {output['meta']['categories']} categories")
print(f"🏢 {output['meta']['brands']} brands")
print(f"💾 Saved to data/bigbasket-converted.json")
