<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Supplier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class InventoryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $products = Product::query()
            ->with(['category', 'supplier'])
            ->when($request->string('search')->toString(), function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('sku', 'like', "%{$search}%")
                        ->orWhere('barcode', 'like', "%{$search}%")
                        ->orWhere('location', 'like', "%{$search}%");
                });
            })
            ->when($request->integer('category_id'), fn ($query, int $categoryId) => $query->where('category_id', $categoryId))
            ->when($request->string('status')->toString(), function ($query, string $status): void {
                if ($status === 'low') {
                    $query->whereColumn('quantity', '<=', 'reorder_level')->where('quantity', '>', 0);
                }

                if ($status === 'out') {
                    $query->where('quantity', '<=', 0);
                }

                if ($status === 'healthy') {
                    $query->whereColumn('quantity', '>', 'reorder_level');
                }
            })
            ->orderBy('name')
            ->get()
            ->map(fn (Product $product) => $this->serializeProduct($product));

        return response()->json([
            'products' => $products,
            'categories' => Category::orderBy('name')->get(),
            'suppliers' => Supplier::orderBy('name')->get(),
            'recentMovements' => StockMovement::with('product:id,name,sku')
                ->latest()
                ->limit(8)
                ->get(),
            'summary' => $this->summary(),
        ]);
    }

    public function storeProduct(Request $request): JsonResponse
    {
        $data = $this->validatedProduct($request);
        $openingQuantity = (int) ($data['quantity'] ?? 0);

        return DB::transaction(function () use ($data, $openingQuantity): JsonResponse {
            $product = Product::create($data);

            if ($openingQuantity !== 0) {
                $product->movements()->create([
                    'movement_type' => 'opening',
                    'quantity_before' => 0,
                    'quantity_change' => $openingQuantity,
                    'quantity_after' => $openingQuantity,
                    'reason' => 'Opening balance',
                    'reference' => 'Initial setup',
                ]);
            }

            return response()->json([
                'product' => $this->serializeProduct($product->load(['category', 'supplier'])),
                'summary' => $this->summary(),
            ], 201);
        });
    }

    public function updateProduct(Request $request, Product $product): JsonResponse
    {
        $data = $this->validatedProduct($request, $product);
        $incomingQuantity = (int) $data['quantity'];
        $previousQuantity = (int) $product->quantity;

        return DB::transaction(function () use ($product, $data, $incomingQuantity, $previousQuantity): JsonResponse {
            $product->update($data);

            if ($incomingQuantity !== $previousQuantity) {
                $product->movements()->create([
                    'movement_type' => 'adjustment',
                    'quantity_before' => $previousQuantity,
                    'quantity_change' => $incomingQuantity - $previousQuantity,
                    'quantity_after' => $incomingQuantity,
                    'reason' => 'Manual quantity adjustment',
                    'reference' => 'Product edit',
                ]);
            }

            return response()->json([
                'product' => $this->serializeProduct($product->fresh(['category', 'supplier'])),
                'summary' => $this->summary(),
            ]);
        });
    }

    public function deleteProduct(Product $product): JsonResponse
    {
        $product->delete();

        return response()->json([
            'summary' => $this->summary(),
        ]);
    }

    public function storeMovement(Request $request, Product $product): JsonResponse
    {
        $data = $request->validate([
            'movement_type' => ['required', Rule::in(['stock_in', 'stock_out', 'adjustment'])],
            'quantity' => ['required', 'integer', 'min:1'],
            'reason' => ['nullable', 'string', 'max:255'],
            'reference' => ['nullable', 'string', 'max:120'],
        ]);

        return DB::transaction(function () use ($data, $product): JsonResponse {
            $before = (int) $product->quantity;
            $change = match ($data['movement_type']) {
                'stock_in' => (int) $data['quantity'],
                'stock_out' => -1 * (int) $data['quantity'],
                'adjustment' => (int) $data['quantity'] - $before,
            };
            $after = $before + $change;

            if ($after < 0) {
                throw ValidationException::withMessages([
                    'quantity' => 'Stock out cannot exceed the available quantity.',
                ]);
            }

            $product->update(['quantity' => $after]);
            $product->movements()->create([
                'movement_type' => $data['movement_type'],
                'quantity_before' => $before,
                'quantity_change' => $change,
                'quantity_after' => $after,
                'reason' => $data['reason'] ?? null,
                'reference' => $data['reference'] ?? null,
            ]);

            return response()->json([
                'product' => $this->serializeProduct($product->fresh(['category', 'supplier'])),
                'recentMovements' => StockMovement::with('product:id,name,sku')->latest()->limit(8)->get(),
                'summary' => $this->summary(),
            ]);
        });
    }

    public function storeCategory(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80', 'unique:categories,name'],
            'description' => ['nullable', 'string', 'max:255'],
            'color' => ['nullable', 'string', 'max:20'],
        ]);

        return response()->json([
            'category' => Category::create($data),
            'categories' => Category::orderBy('name')->get(),
        ], 201);
    }

    public function storeSupplier(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120', 'unique:suppliers,name'],
            'contact_name' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
            'address' => ['nullable', 'string', 'max:255'],
        ]);

        return response()->json([
            'supplier' => Supplier::create($data),
            'suppliers' => Supplier::orderBy('name')->get(),
        ], 201);
    }

    private function validatedProduct(Request $request, ?Product $product = null): array
    {
        return $request->validate([
            'category_id' => ['nullable', 'exists:categories,id'],
            'supplier_id' => ['nullable', 'exists:suppliers,id'],
            'name' => ['required', 'string', 'max:160'],
            'sku' => ['required', 'string', 'max:80', Rule::unique('products', 'sku')->ignore($product)],
            'barcode' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:500'],
            'unit' => ['required', 'string', 'max:30'],
            'cost' => ['required', 'numeric', 'min:0'],
            'price' => ['required', 'numeric', 'min:0'],
            'quantity' => ['required', 'integer', 'min:0'],
            'reorder_level' => ['required', 'integer', 'min:0'],
            'location' => ['nullable', 'string', 'max:80'],
            'is_active' => ['boolean'],
        ]);
    }

    private function serializeProduct(Product $product): array
    {
        return [
            'id' => $product->id,
            'category_id' => $product->category_id,
            'supplier_id' => $product->supplier_id,
            'name' => $product->name,
            'sku' => $product->sku,
            'barcode' => $product->barcode,
            'description' => $product->description,
            'unit' => $product->unit,
            'cost' => (float) $product->cost,
            'price' => (float) $product->price,
            'quantity' => $product->quantity,
            'reorder_level' => $product->reorder_level,
            'location' => $product->location,
            'is_active' => $product->is_active,
            'stock_status' => $product->stock_status,
            'category' => $product->category,
            'supplier' => $product->supplier,
            'inventory_value' => round((float) $product->cost * $product->quantity, 2),
        ];
    }

    private function summary(): array
    {
        $products = Product::query();

        return [
            'total_products' => (clone $products)->count(),
            'total_units' => (clone $products)->sum('quantity'),
            'inventory_value' => round((float) (clone $products)->selectRaw('sum(quantity * cost) as value')->value('value'), 2),
            'low_stock' => (clone $products)->whereColumn('quantity', '<=', 'reorder_level')->where('quantity', '>', 0)->count(),
            'out_of_stock' => (clone $products)->where('quantity', '<=', 0)->count(),
        ];
    }
}
