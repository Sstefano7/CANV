import { useState, useEffect } from 'react';
import { MessageCircle, ShoppingBag } from '../../icons';
import { db } from '../../lib/db';
import type { Product, ProductCategory } from '../../types';
import './ShopPage.css';

const CATEGORIES: { value: ProductCategory | 'todos'; label: string }[] = [
  { value: 'todos', label: 'Todo' },
  { value: 'camisetas', label: 'Camisetas' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'accesorios', label: 'Accesorios' },
];

export default function ShopPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [activeCategory, setActiveCategory] = useState<ProductCategory | 'todos'>('todos');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProducts = async () => {
      const { data } = await db
        .from('productos')
        .select('*')
        .eq('is_available', true)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (data) setProducts(data as Product[]);
      setLoading(false);
    };
    fetchProducts();
  }, []);

  const filtered =
    activeCategory === 'todos' ? products : products.filter((p) => p.category === activeCategory);

  return (
    <div>
      <div className="page-header-banner">
        <img src="/images/club/primera.jpg" alt="Tienda" className="page-header-bg" />
        <div className="page-header-overlay" />
        <div className="container page-header-content">
          <div className="section-label" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Shop Oficial
          </div>
          <h1 className="page-header-title">Tienda C.A.N.V.</h1>
          <p className="page-header-subtitle">Indumentaria y merchandising oficial del club</p>
        </div>
      </div>

      <div className="section" style={{ background: 'var(--color-bg-section)' }}>
        <div className="container">
          {/* Category Filter */}
          <div style={{ marginBottom: 'var(--space-10)' }}>
            <div className="tabs">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  className={`tab ${activeCategory === cat.value ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat.value)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Products Grid */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
              <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
            </div>
          ) : filtered.length > 0 ? (
            <div className="shop-grid stagger">
              {filtered.map((product) => (
                <div key={product.id} className="shop-card animate-fade-in-up">
                  <div className="shop-card-img-wrap">
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="shop-card-img"
                      loading="lazy"
                      onError={(e) => {
                        const t = e.target as HTMLImageElement;
                        t.src = '/escudo.png';
                        t.style.objectFit = 'contain';
                        t.style.padding = '24px';
                      }}
                    />
                    {!product.is_available && (
                      <div className="shop-sold-out-overlay">
                        <span>Sin Stock</span>
                      </div>
                    )}
                    <div className="shop-card-badge-cat">{product.category}</div>
                  </div>
                  <div className="shop-card-body">
                    <h3 className="shop-card-name">{product.name}</h3>
                    <p className="shop-card-desc">{product.description}</p>
                    <div className="shop-card-footer">
                      <div className="shop-card-price">
                        ${product.price.toLocaleString('es-AR')}
                      </div>
                      {product.is_available ? (
                        <a
                          href={product.whatsapp_link || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-primary btn-sm"
                        >
                          <MessageCircle size={14} />
                          Comprar por WhatsApp
                        </a>
                      ) : (
                        <span className="badge badge-danger">Sin Stock</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <div
                className="empty-state-icon"
                style={{ display: 'flex', justifyContent: 'center' }}
              >
                <ShoppingBag size={36} />
              </div>
              <p className="empty-state-title">No hay productos</p>
              <p className="empty-state-text">Pronto sumaremos más productos a la tienda.</p>
            </div>
          )}

          {/* WhatsApp CTA Banner */}
          <div className="shop-whatsapp-banner">
            <div
              className="shop-whatsapp-banner-icon"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <MessageCircle size={28} />
            </div>
            <div>
              <h3 className="shop-whatsapp-title">¿No encontrás lo que buscás?</h3>
              <p className="shop-whatsapp-text">
                Contactanos directamente y te ayudamos a conseguirlo.
              </p>
            </div>
            <a
              href={`https://wa.me/${import.meta.env.VITE_CLUB_WHATSAPP || '5493454000000'}?text=Hola!+Quiero+consultar+sobre+indumentaria+del+CANV`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
            >
              <MessageCircle size={16} /> Consultar al club
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
