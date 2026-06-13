#!/usr/bin/env node
/**
 * Merge all product catalogs into final catalog
 */
import { readFileSync, writeFileSync } from 'fs';

console.log('🔄 Merging all product catalogs...\n');

// Load all catalogs
const catalogs = [
  'data/catalog-expanded.json',
  'data/bigbasket-converted.json'
];

let allProducts = [];
let productIds = new Set();

for (const file of catalogs) {
  try {
    const data = JSON.parse(readFileSync(file, 'utf-8'));
    const products = data.products || [];
    
    // Deduplicate by product_id
    const newProducts = products.filter(p => {
      if (productIds.has(p.product_id)) return false;
      productIds.add(p.product_id);
      return true;
    });
    
    allProducts = allProducts.concat(newProducts);
    console.log(`✅ Loaded ${newProducts.length} products from ${file}`);
  } catch (error) {
    console.log(`⚠️  Could not load ${file}: ${error.message}`);
  }
}

// Create final catalog
const finalCatalog = {
  products: allProducts,
  meta: {
    total_products: allProducts.length,
    categories: [...new Set(allProducts.map(p => p.category))].length,
    brands: [...new Set(allProducts.map(p => p.brand))].length,
    generated_at: new Date().toISOString()
  }
};

// Save
writeFileSync(
  'data/catalog-final.json',
  JSON.stringify(finalCatalog, null, 2),
  'utf-8'
);

console.log(`\n📊 Final Catalog Stats:`);
console.log(`   Total Products: ${finalCatalog.meta.total_products}`);
console.log(`   Categories: ${finalCatalog.meta.categories}`);
console.log(`   Brands: ${finalCatalog.meta.brands}`);
console.log(`\n💾 Saved to data/catalog-final.json`);
