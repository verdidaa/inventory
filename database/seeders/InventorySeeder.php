<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Product;
use App\Models\Supplier;
use Illuminate\Database\Seeder;

class InventorySeeder extends Seeder
{
    public function run(): void
    {
        $categories = collect([
            ['name' => 'Office Supplies', 'description' => 'Daily-use consumables', 'color' => '#2563eb'],
            ['name' => 'Electronics', 'description' => 'Devices and accessories', 'color' => '#0f766e'],
            ['name' => 'Packaging', 'description' => 'Boxes, wraps, and labels', 'color' => '#d97706'],
            ['name' => 'Maintenance', 'description' => 'Tools and service materials', 'color' => '#be123c'],
        ])->map(fn (array $category) => Category::firstOrCreate(['name' => $category['name']], $category));

        $suppliers = collect([
            ['name' => 'Northline Trading', 'contact_name' => 'Mara Santos', 'phone' => '+63 917 555 1201', 'email' => 'sales@northline.test'],
            ['name' => 'Metro Office Depot', 'contact_name' => 'Leo Cruz', 'phone' => '+63 917 555 3302', 'email' => 'orders@metrooffice.test'],
            ['name' => 'Prime Pack Solutions', 'contact_name' => 'Nina Reyes', 'phone' => '+63 917 555 8400', 'email' => 'supply@primepack.test'],
        ])->map(fn (array $supplier) => Supplier::firstOrCreate(['name' => $supplier['name']], $supplier));

        $items = [
            ['name' => 'Bond Paper A4 80gsm', 'sku' => 'OFF-A4-80', 'category' => 'Office Supplies', 'supplier' => 'Metro Office Depot', 'unit' => 'ream', 'cost' => 178, 'price' => 225, 'quantity' => 42, 'reorder_level' => 12, 'location' => 'Rack A1'],
            ['name' => 'Thermal Receipt Roll 58mm', 'sku' => 'OFF-TR-58', 'category' => 'Office Supplies', 'supplier' => 'Northline Trading', 'unit' => 'roll', 'cost' => 28, 'price' => 40, 'quantity' => 10, 'reorder_level' => 20, 'location' => 'Rack A3'],
            ['name' => 'USB Barcode Scanner', 'sku' => 'ELC-SCN-USB', 'category' => 'Electronics', 'supplier' => 'Northline Trading', 'unit' => 'unit', 'cost' => 1450, 'price' => 2200, 'quantity' => 8, 'reorder_level' => 3, 'location' => 'Cabinet E2'],
            ['name' => 'Label Sticker 100x150', 'sku' => 'PKG-LBL-100150', 'category' => 'Packaging', 'supplier' => 'Prime Pack Solutions', 'unit' => 'pack', 'cost' => 310, 'price' => 455, 'quantity' => 16, 'reorder_level' => 8, 'location' => 'Rack P2'],
            ['name' => 'Corrugated Box Medium', 'sku' => 'PKG-BOX-MED', 'category' => 'Packaging', 'supplier' => 'Prime Pack Solutions', 'unit' => 'bundle', 'cost' => 520, 'price' => 680, 'quantity' => 0, 'reorder_level' => 10, 'location' => 'Bay B1'],
            ['name' => 'Packing Tape Clear 48mm', 'sku' => 'PKG-TAPE-48C', 'category' => 'Packaging', 'supplier' => 'Prime Pack Solutions', 'unit' => 'roll', 'cost' => 42, 'price' => 65, 'quantity' => 74, 'reorder_level' => 25, 'location' => 'Rack P1'],
            ['name' => 'Precision Screwdriver Set', 'sku' => 'MNT-SDRV-12', 'category' => 'Maintenance', 'supplier' => 'Northline Trading', 'unit' => 'set', 'cost' => 260, 'price' => 390, 'quantity' => 5, 'reorder_level' => 4, 'location' => 'Toolroom'],
        ];

        foreach ($items as $item) {
            $product = Product::firstOrCreate(
                ['sku' => $item['sku']],
                [
                    'name' => $item['name'],
                    'category_id' => $categories->firstWhere('name', $item['category'])->id,
                    'supplier_id' => $suppliers->firstWhere('name', $item['supplier'])->id,
                    'unit' => $item['unit'],
                    'cost' => $item['cost'],
                    'price' => $item['price'],
                    'quantity' => $item['quantity'],
                    'reorder_level' => $item['reorder_level'],
                    'location' => $item['location'],
                    'is_active' => true,
                ],
            );

            if ($product->wasRecentlyCreated && $product->quantity > 0) {
                $product->movements()->create([
                    'movement_type' => 'opening',
                    'quantity_before' => 0,
                    'quantity_change' => $product->quantity,
                    'quantity_after' => $product->quantity,
                    'reason' => 'Seed stock',
                    'reference' => 'Demo data',
                ]);
            }
        }
    }
}
