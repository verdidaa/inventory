import './bootstrap';
import '../css/app.css';

import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
    AlertTriangle,
    Archive,
    Boxes,
    CheckCircle2,
    CircleDollarSign,
    ClipboardList,
    Edit3,
    Filter,
    Layers3,
    Minus,
    PackagePlus,
    Plus,
    RefreshCw,
    Search,
    Settings2,
    Trash2,
    Truck,
    X,
} from 'lucide-react';

const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '';

const blankProduct = {
    name: '',
    sku: '',
    barcode: '',
    description: '',
    category_id: '',
    supplier_id: '',
    unit: 'pcs',
    cost: '0.00',
    price: '0.00',
    quantity: 0,
    reorder_level: 5,
    location: '',
    is_active: true,
};

const emptyInventory = {
    products: [],
    categories: [],
    suppliers: [],
    recentMovements: [],
    summary: {
        total_products: 0,
        total_units: 0,
        inventory_value: 0,
        low_stock: 0,
        out_of_stock: 0,
    },
};

function money(value) {
    return new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
        maximumFractionDigits: 2,
    }).format(Number(value ?? 0));
}

function number(value) {
    return new Intl.NumberFormat('en-PH').format(Number(value ?? 0));
}

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-CSRF-TOKEN': csrfToken,
            ...(options.headers ?? {}),
        },
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
        const firstError = payload.errors ? Object.values(payload.errors).flat()[0] : null;
        throw new Error(firstError || payload.message || 'Request failed.');
    }

    return payload;
}

function App() {
    const [inventory, setInventory] = useState(emptyInventory);
    const [filters, setFilters] = useState({ search: '', category_id: '', status: '' });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [productModal, setProductModal] = useState({ open: false, product: null });
    const [movementModal, setMovementModal] = useState({ open: false, product: null });
    const [categoryName, setCategoryName] = useState('');
    const [supplierName, setSupplierName] = useState('');

    const query = useMemo(() => {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([key, value]) => {
            if (value) {
                params.set(key, value);
            }
        });

        return params.toString();
    }, [filters]);

    async function loadInventory() {
        setLoading(true);
        setError('');

        try {
            const data = await apiRequest(`/api/inventory${query ? `?${query}` : ''}`);
            setInventory(data);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadInventory();
    }, [query]);

    function mergeProduct(product, summary, recentMovements = inventory.recentMovements) {
        setInventory((current) => ({
            ...current,
            products: current.products.some((item) => item.id === product.id)
                ? current.products.map((item) => (item.id === product.id ? product : item))
                : [...current.products, product].sort((a, b) => a.name.localeCompare(b.name)),
            summary,
            recentMovements,
        }));
    }

    async function saveProduct(product) {
        setSaving(true);
        setError('');

        try {
            const isEditing = Boolean(product.id);
            const payload = {
                ...product,
                category_id: product.category_id || null,
                supplier_id: product.supplier_id || null,
                cost: Number(product.cost || 0),
                price: Number(product.price || 0),
                quantity: Number(product.quantity || 0),
                reorder_level: Number(product.reorder_level || 0),
                is_active: Boolean(product.is_active),
            };
            const data = await apiRequest(isEditing ? `/api/products/${product.id}` : '/api/products', {
                method: isEditing ? 'PUT' : 'POST',
                body: JSON.stringify(payload),
            });

            mergeProduct(data.product, data.summary);
            setProductModal({ open: false, product: null });
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    async function deleteProduct(product) {
        if (!window.confirm(`Delete ${product.name}?`)) {
            return;
        }

        setSaving(true);
        setError('');

        try {
            const data = await apiRequest(`/api/products/${product.id}`, { method: 'DELETE' });
            setInventory((current) => ({
                ...current,
                products: current.products.filter((item) => item.id !== product.id),
                summary: data.summary,
            }));
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    async function saveMovement(movement) {
        setSaving(true);
        setError('');

        try {
            const data = await apiRequest(`/api/products/${movement.product_id}/stock-movements`, {
                method: 'POST',
                body: JSON.stringify({
                    movement_type: movement.movement_type,
                    quantity: Number(movement.quantity || 0),
                    reason: movement.reason,
                    reference: movement.reference,
                }),
            });

            mergeProduct(data.product, data.summary, data.recentMovements);
            setMovementModal({ open: false, product: null });
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    async function createCategory(event) {
        event.preventDefault();

        if (!categoryName.trim()) {
            return;
        }

        setSaving(true);
        setError('');

        try {
            const data = await apiRequest('/api/categories', {
                method: 'POST',
                body: JSON.stringify({ name: categoryName.trim() }),
            });
            setInventory((current) => ({ ...current, categories: data.categories }));
            setCategoryName('');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    async function createSupplier(event) {
        event.preventDefault();

        if (!supplierName.trim()) {
            return;
        }

        setSaving(true);
        setError('');

        try {
            const data = await apiRequest('/api/suppliers', {
                method: 'POST',
                body: JSON.stringify({ name: supplierName.trim() }),
            });
            setInventory((current) => ({ ...current, suppliers: data.suppliers }));
            setSupplierName('');
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <main className="app-shell">
            <header className="topbar">
                <div>
                    <p className="eyebrow">Local desktop inventory</p>
                    <h1>Inventory System</h1>
                </div>
                <div className="topbar-actions">
                    <button className="ghost-button" type="button" onClick={loadInventory} disabled={loading}>
                        <RefreshCw size={17} />
                        Refresh
                    </button>
                    <button
                        className="primary-button"
                        type="button"
                        onClick={() => setProductModal({ open: true, product: null })}
                    >
                        <PackagePlus size={18} />
                        New Product
                    </button>
                </div>
            </header>

            {error ? (
                <div className="alert">
                    <AlertTriangle size={18} />
                    <span>{error}</span>
                    <button type="button" onClick={() => setError('')} aria-label="Dismiss alert">
                        <X size={16} />
                    </button>
                </div>
            ) : null}

            <section className="stats-grid">
                <StatCard icon={Boxes} label="Products" value={number(inventory.summary.total_products)} tone="blue" />
                <StatCard icon={ClipboardList} label="Units on hand" value={number(inventory.summary.total_units)} tone="green" />
                <StatCard icon={CircleDollarSign} label="Inventory value" value={money(inventory.summary.inventory_value)} tone="amber" />
                <StatCard icon={AlertTriangle} label="Low or out" value={number(inventory.summary.low_stock + inventory.summary.out_of_stock)} tone="rose" />
            </section>

            <section className="workspace-grid">
                <div className="inventory-panel">
                    <div className="panel-heading">
                        <div>
                            <p className="eyebrow">Stock control</p>
                            <h2>Products</h2>
                        </div>
                        <div className="table-count">{loading ? 'Loading...' : `${inventory.products.length} shown`}</div>
                    </div>

                    <div className="filters">
                        <label className="search-box">
                            <Search size={17} />
                            <input
                                value={filters.search}
                                onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
                                placeholder="Search name, SKU, barcode, location"
                            />
                        </label>
                        <label className="filter-control">
                            <Layers3 size={16} />
                            <select
                                value={filters.category_id}
                                onChange={(event) => setFilters((current) => ({ ...current, category_id: event.target.value }))}
                            >
                                <option value="">All categories</option>
                                {inventory.categories.map((category) => (
                                    <option key={category.id} value={category.id}>
                                        {category.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="filter-control">
                            <Filter size={16} />
                            <select
                                value={filters.status}
                                onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}
                            >
                                <option value="">All status</option>
                                <option value="healthy">Healthy</option>
                                <option value="low">Low stock</option>
                                <option value="out">Out of stock</option>
                            </select>
                        </label>
                    </div>

                    <ProductTable
                        products={inventory.products}
                        loading={loading}
                        onEdit={(product) => setProductModal({ open: true, product })}
                        onDelete={deleteProduct}
                        onMovement={(product) => setMovementModal({ open: true, product })}
                    />
                </div>

                <aside className="side-panel">
                    <div className="panel-heading compact">
                        <div>
                            <p className="eyebrow">Activity</p>
                            <h2>Recent Movements</h2>
                        </div>
                    </div>
                    <div className="movement-list">
                        {inventory.recentMovements.length ? (
                            inventory.recentMovements.map((movement) => (
                                <MovementItem key={movement.id} movement={movement} />
                            ))
                        ) : (
                            <div className="empty-state">
                                <Archive size={28} />
                                <span>No stock movement yet</span>
                            </div>
                        )}
                    </div>

                    <div className="setup-panel">
                        <div className="setup-heading">
                            <Settings2 size={18} />
                            <h3>Quick Setup</h3>
                        </div>
                        <form onSubmit={createCategory} className="inline-form">
                            <input
                                value={categoryName}
                                onChange={(event) => setCategoryName(event.target.value)}
                                placeholder="New category"
                            />
                            <button type="submit" aria-label="Add category" disabled={saving}>
                                <Plus size={17} />
                            </button>
                        </form>
                        <form onSubmit={createSupplier} className="inline-form">
                            <input
                                value={supplierName}
                                onChange={(event) => setSupplierName(event.target.value)}
                                placeholder="New supplier"
                            />
                            <button type="submit" aria-label="Add supplier" disabled={saving}>
                                <Plus size={17} />
                            </button>
                        </form>
                    </div>
                </aside>
            </section>

            {productModal.open ? (
                <ProductModal
                    product={productModal.product}
                    categories={inventory.categories}
                    suppliers={inventory.suppliers}
                    saving={saving}
                    onClose={() => setProductModal({ open: false, product: null })}
                    onSave={saveProduct}
                />
            ) : null}

            {movementModal.open ? (
                <MovementModal
                    product={movementModal.product}
                    saving={saving}
                    onClose={() => setMovementModal({ open: false, product: null })}
                    onSave={saveMovement}
                />
            ) : null}
        </main>
    );
}

function StatCard({ icon: Icon, label, value, tone }) {
    return (
        <article className={`stat-card ${tone}`}>
            <div className="stat-icon">
                <Icon size={21} />
            </div>
            <div>
                <span>{label}</span>
                <strong>{value}</strong>
            </div>
        </article>
    );
}

function ProductTable({ products, loading, onEdit, onDelete, onMovement }) {
    if (loading) {
        return (
            <div className="empty-state table-empty">
                <RefreshCw size={30} />
                <span>Loading inventory</span>
            </div>
        );
    }

    if (!products.length) {
        return (
            <div className="empty-state table-empty">
                <Archive size={30} />
                <span>No products found</span>
            </div>
        );
    }

    return (
        <div className="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Item</th>
                        <th>Category</th>
                        <th>Qty</th>
                        <th>Cost</th>
                        <th>Price</th>
                        <th>Value</th>
                        <th>Status</th>
                        <th className="actions-col">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {products.map((product) => (
                        <tr key={product.id}>
                            <td>
                                <div className="item-cell">
                                    <strong>{product.name}</strong>
                                    <span>{product.sku} {product.location ? `- ${product.location}` : ''}</span>
                                </div>
                            </td>
                            <td>{product.category?.name ?? 'Unassigned'}</td>
                            <td>
                                <strong>{number(product.quantity)}</strong>
                                <span className="unit-text"> {product.unit}</span>
                            </td>
                            <td>{money(product.cost)}</td>
                            <td>{money(product.price)}</td>
                            <td>{money(product.inventory_value)}</td>
                            <td>
                                <StockBadge status={product.stock_status} />
                            </td>
                            <td>
                                <div className="row-actions">
                                    <button type="button" title="Move stock" onClick={() => onMovement(product)}>
                                        <PackagePlus size={16} />
                                    </button>
                                    <button type="button" title="Edit product" onClick={() => onEdit(product)}>
                                        <Edit3 size={16} />
                                    </button>
                                    <button type="button" title="Delete product" onClick={() => onDelete(product)}>
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function StockBadge({ status }) {
    const label = {
        healthy: 'Healthy',
        low: 'Low',
        out: 'Out',
    }[status] ?? 'Unknown';

    return <span className={`stock-badge ${status}`}>{label}</span>;
}

function MovementItem({ movement }) {
    const positive = movement.quantity_change > 0;
    const Icon = positive ? Plus : movement.quantity_change < 0 ? Minus : CheckCircle2;

    return (
        <div className="movement-item">
            <div className={`movement-icon ${positive ? 'positive' : 'negative'}`}>
                <Icon size={16} />
            </div>
            <div>
                <strong>{movement.product?.name ?? 'Product removed'}</strong>
                <span>
                    {movement.movement_type.replace('_', ' ')} - {movement.quantity_change > 0 ? '+' : ''}
                    {movement.quantity_change} units
                </span>
            </div>
        </div>
    );
}

function ProductModal({ product, categories, suppliers, saving, onClose, onSave }) {
    const [form, setForm] = useState(product ? { ...product } : blankProduct);

    function updateField(field, value) {
        setForm((current) => ({ ...current, [field]: value }));
    }

    function submit(event) {
        event.preventDefault();
        onSave(form);
    }

    return (
        <Modal title={product ? 'Edit Product' : 'New Product'} onClose={onClose}>
            <form className="product-form" onSubmit={submit}>
                <label className="span-2">
                    Product name
                    <input value={form.name} onChange={(event) => updateField('name', event.target.value)} required />
                </label>
                <label>
                    SKU
                    <input value={form.sku} onChange={(event) => updateField('sku', event.target.value)} required />
                </label>
                <label>
                    Barcode
                    <input value={form.barcode ?? ''} onChange={(event) => updateField('barcode', event.target.value)} />
                </label>
                <label>
                    Category
                    <select value={form.category_id ?? ''} onChange={(event) => updateField('category_id', event.target.value)}>
                        <option value="">Unassigned</option>
                        {categories.map((category) => (
                            <option key={category.id} value={category.id}>
                                {category.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Supplier
                    <select value={form.supplier_id ?? ''} onChange={(event) => updateField('supplier_id', event.target.value)}>
                        <option value="">Unassigned</option>
                        {suppliers.map((supplier) => (
                            <option key={supplier.id} value={supplier.id}>
                                {supplier.name}
                            </option>
                        ))}
                    </select>
                </label>
                <label>
                    Unit
                    <input value={form.unit} onChange={(event) => updateField('unit', event.target.value)} required />
                </label>
                <label>
                    Quantity
                    <input
                        type="number"
                        min="0"
                        value={form.quantity}
                        onChange={(event) => updateField('quantity', event.target.value)}
                        required
                    />
                </label>
                <label>
                    Reorder level
                    <input
                        type="number"
                        min="0"
                        value={form.reorder_level}
                        onChange={(event) => updateField('reorder_level', event.target.value)}
                        required
                    />
                </label>
                <label>
                    Cost
                    <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.cost}
                        onChange={(event) => updateField('cost', event.target.value)}
                        required
                    />
                </label>
                <label>
                    Price
                    <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form.price}
                        onChange={(event) => updateField('price', event.target.value)}
                        required
                    />
                </label>
                <label className="span-2">
                    Location
                    <input value={form.location ?? ''} onChange={(event) => updateField('location', event.target.value)} />
                </label>
                <label className="span-2">
                    Description
                    <textarea value={form.description ?? ''} onChange={(event) => updateField('description', event.target.value)} />
                </label>
                <div className="modal-actions span-2">
                    <button className="ghost-button" type="button" onClick={onClose}>
                        Cancel
                    </button>
                    <button className="primary-button" type="submit" disabled={saving}>
                        {saving ? 'Saving...' : 'Save Product'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

function MovementModal({ product, saving, onClose, onSave }) {
    const [form, setForm] = useState({
        product_id: product.id,
        movement_type: 'stock_in',
        quantity: 1,
        reason: '',
        reference: '',
    });

    function updateField(field, value) {
        setForm((current) => ({ ...current, [field]: value }));
    }

    function submit(event) {
        event.preventDefault();
        onSave(form);
    }

    return (
        <Modal title="Move Stock" onClose={onClose}>
            <form className="movement-form" onSubmit={submit}>
                <div className="stock-context">
                    <strong>{product.name}</strong>
                    <span>
                        Current stock: {number(product.quantity)} {product.unit}
                    </span>
                </div>
                <label>
                    Movement type
                    <select value={form.movement_type} onChange={(event) => updateField('movement_type', event.target.value)}>
                        <option value="stock_in">Stock in</option>
                        <option value="stock_out">Stock out</option>
                        <option value="adjustment">Set exact quantity</option>
                    </select>
                </label>
                <label>
                    {form.movement_type === 'adjustment' ? 'Target quantity' : 'Quantity'}
                    <input
                        type="number"
                        min="1"
                        value={form.quantity}
                        onChange={(event) => updateField('quantity', event.target.value)}
                        required
                    />
                </label>
                <label>
                    Reference
                    <input value={form.reference} onChange={(event) => updateField('reference', event.target.value)} />
                </label>
                <label>
                    Reason
                    <textarea value={form.reason} onChange={(event) => updateField('reason', event.target.value)} />
                </label>
                <div className="modal-actions">
                    <button className="ghost-button" type="button" onClick={onClose}>
                        Cancel
                    </button>
                    <button className="primary-button" type="submit" disabled={saving}>
                        {saving ? 'Saving...' : 'Apply Movement'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}

function Modal({ title, onClose, children }) {
    return (
        <div className="modal-backdrop" role="presentation">
            <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
                <header>
                    <h2>{title}</h2>
                    <button type="button" onClick={onClose} aria-label="Close modal">
                        <X size={18} />
                    </button>
                </header>
                {children}
            </section>
        </div>
    );
}

createRoot(document.getElementById('root')).render(<App />);
