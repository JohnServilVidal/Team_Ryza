'use client';
import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/utils/supabase/client';
import Link from 'next/link';
import { toast } from 'sonner';

// Interfaces para sa Part 1 (Existing)
interface Sale {
  id: string;
  product_name: string;
  quantity: number;
  total_price: number;
  created_at: string;
}

interface Product {
  id: string;
  name: string;
  sku: string;
  stock: number;
  price: number;
}

// Interfaces para sa Part 2 (Issue #103)
interface TopCustomerRow {
  custNo: string;
  custName: string;
  totalSales: number;
}

interface TopProductRow {
  prodCode: string;
  description: string;
  qtySold: number;
  salesAmount: number;
}

interface TopSaleRow {
  transNo: string;
  salesDate: string;
  customer: string;
  employee: string;
  total: number;
}

type ReportTab = 'overview' | 'top-customers' | 'top-products' | 'top-sales';

export default function ReportsPage() {
  const supabase = createClient();

  // Tab & Authorization States
  const [activeTab, setActiveTab] = useState<ReportTab>('overview');
  const [allowedReports, setAllowedReports] = useState<string[]>([
    'Top Customers',
    'Top Products',
    'Top Sales',
  ]);

  // Part 1 States
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingOverview, setLoadingOverview] = useState(true);

  // Part 2 Filters State
  const [fromDate, setFromDate] = useState('2026-10-01');
  const [toDate, setToDate] = useState('2026-10-31');
  const [topN, setTopN] = useState<number>(10);
  const [loadingPart2, setLoadingPart2] = useState(false);

  // Part 2 Data States
  const [topCustomers, setTopCustomers] = useState<TopCustomerRow[]>([]);
  const [topProducts, setTopProducts] = useState<TopProductRow[]>([]);
  const [topSales, setTopSales] = useState<TopSaleRow[]>([]);

  // 1. I-check ang Per-Report Rights ng naka-login na user
  const fetchUserRights = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Kunin ang role ng user mula sa USERS table
      const { data: userRecord } = await supabase
        .from('USERS')
        .select('userId, role')
        .eq('email', user.email)
        .single();

      if (!userRecord) return;

      // Kung Superadmin o Admin, may access sa lahat ng reports
      if (userRecord.role === 'Superadmin' || userRecord.role === 'Admin') {
        setAllowedReports(['Top Customers', 'Top Products', 'Top Sales']);
        return;
      }

      // Kung regular User, kunin ang naka-assign na rights mula sa USERRIGHTS + RIGHTS
      const { data: rightsData } = await supabase
        .from('USERRIGHTS')
        .select('rightCode, RIGHTS(description)')
        .eq('userId', userRecord.userId);

      if (rightsData) {
        const descriptions = rightsData.map((r: Record<string, unknown>) => {
          const rightObj = r.RIGHTS as { description?: string } | null;
          return rightObj?.description || String(r.rightCode ?? '');
        });
        setAllowedReports(descriptions);
      }
    } catch (err) {
      console.error('Error checking rights:', err);
    }
  }, [supabase]);

  // 2. Fetch Data para sa Part 1 (Overview)
 // 2. Fetch Data para sa Part 1 (Overview) gamit ang v_saleline view
  // 2. Fetch Data para sa Part 1 (Overview) na may date filter para salain ang mga lumang test data
  const fetchOverviewData = useCallback(async () => {
    setLoadingOverview(true);
    try {
      // Nilagyan natin ng .gte('salesDate', '2026-11-01') para mga bago at totoong transaksiyon na lang ang lumitaw
      const { data: lineData } = await supabase
        .from('v_saleline')
        .select('*')
        .gte('salesDate', '2026-11-01') // Maaari mong baguhin ang petsang ito kung kailan mo gustong magsimula
        .order('salesDate', { ascending: false });

      const { data: prodData } = await supabase.from('products').select('*');

      if (lineData) {
        const formattedSales = lineData.map((item: Record<string, unknown>, index: number) => ({
          id: String(item.transNo || `TR-${index}`),
          product_name: String(item.description || item.prodCode || ''),
          quantity: Number(item.quantity || 0),
          total_price: Number(item.lineTotal || 0),
          created_at: String(item.salesDate || new Date().toISOString()),
        }))
         .filter((sale) => sale.total_price > 0); // Siguradong wala nang zero amount na makakalusot

        setSales(formattedSales);
      }

      setProducts(prodData || []);
    } catch (err) {
      console.error('Error loading overview data:', err);
    } finally {
      setLoadingOverview(false);
    }
  }, [supabase]);
  // 3. Fetch Data para sa Part 2 (Top Customers, Top Products, Top Sales gamit ang v_saleline)
  const fetchTopReports = useCallback(async () => {
    if (activeTab === 'overview') return;
    setLoadingPart2(true);
    try {
      // Kunin ang active sale lines sa loob ng date range mula sa v_saleline view
      const { data: lines, error } = await supabase
        .from('v_saleline')
        .select('*')
        .gte('salesDate', fromDate)
        .lte('salesDate', toDate);

      if (error) {
        toast.error('Failed to load report data: ' + error.message);
        setLoadingPart2(false);
        return;
      }

      const rows = lines || [];

      if (activeTab === 'top-customers') {
        const grouped = new Map<string, TopCustomerRow>();
        rows.forEach((r) => {
          const key = r.custNo;
          const existing = grouped.get(key) || {
            custNo: r.custNo,
            custName: r.custName || r.custNo,
            totalSales: 0,
          };
          existing.totalSales += Number(r.lineTotal || 0);
          grouped.set(key, existing);
        });
        const sorted = Array.from(grouped.values())
          .sort((a, b) => b.totalSales - a.totalSales)
          .slice(0, topN);
        setTopCustomers(sorted);
      } else if (activeTab === 'top-products') {
        const grouped = new Map<string, TopProductRow>();
        rows.forEach((r) => {
          const key = r.prodCode;
          const existing = grouped.get(key) || {
            prodCode: r.prodCode,
            description: r.description || r.prodCode,
            qtySold: 0,
            salesAmount: 0,
          };
          existing.qtySold += Number(r.quantity || 0);
          existing.salesAmount += Number(r.lineTotal || 0);
          grouped.set(key, existing);
        });
        const sorted = Array.from(grouped.values())
          .sort((a, b) => b.salesAmount - a.salesAmount)
          .slice(0, topN);
        setTopProducts(sorted);
      } else if (activeTab === 'top-sales') {
        const grouped = new Map<string, TopSaleRow>();
        rows.forEach((r) => {
          const key = r.transNo;
          const existing = grouped.get(key) || {
            transNo: r.transNo,
            salesDate: r.salesDate,
            customer: r.custName || r.custNo,
            employee: r.empName || r.empNo,
            total: 0,
          };
          existing.total += Number(r.lineTotal || 0);
          grouped.set(key, existing);
        });
        const sorted = Array.from(grouped.values())
          .sort((a, b) => b.total - a.total)
          .slice(0, topN);
        setTopSales(sorted);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPart2(false);
    }
  }, [activeTab, fromDate, toDate, topN, supabase]);

  // Ayusin ang useEffect para hindi mag-trigger ng cascading renders warning
  useEffect(() => {
    let isMounted = true;
    
    const loadInitialData = async () => {
      if (isMounted) {
        await fetchUserRights();
        await fetchOverviewData();
      }
    };

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, [fetchUserRights, fetchOverviewData]);

  useEffect(() => {
    let isMounted = true;

    const loadTopReports = async () => {
      if (isMounted) {
        await fetchTopReports();
      }
    };

    loadTopReports();

    return () => {
      isMounted = false;
    };
  }, [fetchTopReports]);
  // Print & Save as PDF Handlers
  const handlePrintOrPDF = () => {
    window.print();
  };

  // Part 1 Analytics
  const totalRevenue = sales.reduce(
    (acc, curr) => acc + Number(curr.total_price || 0),
    0
  );
  const totalItemsSold = sales.reduce(
    (acc, curr) => acc + Number(curr.quantity || 0),
    0
  );
  const lowStockProducts = products.filter((p) => p.stock <= 5);

  const canViewCustomers = allowedReports.includes('Top Customers');
  const canViewProducts = allowedReports.includes('Top Products');
  const canViewSales = allowedReports.includes('Top Sales');

  return (
    <div className="min-h-screen bg-slate-950 text-white p-8 print:bg-white print:text-black print:p-0">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
       <div className="flex justify-between items-center print:hidden">
  <div>
    <Link href="/" className="text-sm text-blue-400 hover:underline">
      ← Back to Dashboard
    </Link>
    <h1 className="text-3xl font-bold mt-2">Reports & Analytics</h1>
    <p className="text-sm text-slate-400">
      Business overview, inventory metrics, and top sales performance.
    </p>
  </div>
  <Link
    href="/reports/lists"
    className="inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
  >
    Master Lists &amp; Employee Reports →
  </Link>
</div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap border-b border-slate-800 gap-2 print:hidden">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2.5 text-sm font-medium rounded-t-lg border-b-2 transition ${
              activeTab === 'overview'
                ? 'border-blue-500 text-blue-400 bg-slate-900/60'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Overview & Audit Trail
          </button>
          {canViewCustomers && (
            <button
              onClick={() => setActiveTab('top-customers')}
              className={`px-4 py-2.5 text-sm font-medium rounded-t-lg border-b-2 transition ${
                activeTab === 'top-customers'
                  ? 'border-blue-500 text-blue-400 bg-slate-900/60'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              Top Customers
            </button>
          )}
          {canViewProducts && (
            <button
              onClick={() => setActiveTab('top-products')}
              className={`px-4 py-2.5 text-sm font-medium rounded-t-lg border-b-2 transition ${
                activeTab === 'top-products'
                  ? 'border-blue-500 text-blue-400 bg-slate-900/60'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              Top Products
            </button>
          )}
          {canViewSales && (
            <button
              onClick={() => setActiveTab('top-sales')}
              className={`px-4 py-2.5 text-sm font-medium rounded-t-lg border-b-2 transition ${
                activeTab === 'top-sales'
                  ? 'border-blue-500 text-blue-400 bg-slate-900/60'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              Top Sales
            </button>
          )}
        </div>

        {/* TAB 1: EXISTING OVERVIEW & AUDIT TRAIL */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg">
                <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  Total Revenue
                </h3>
                <p className="text-3xl font-bold text-emerald-400 mt-2">
                  ₱{totalRevenue.toFixed(2)}
                </p>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg">
                <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  Total Items Sold
                </h3>
                <p className="text-3xl font-bold text-blue-400 mt-2">{totalItemsSold}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-lg">
                <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  Low Stock Alerts
                </h3>
                <p className="text-3xl font-bold text-amber-400 mt-2">
                  {lowStockProducts.length} items
                </p>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-xl space-y-4">
              <h2 className="text-lg font-bold text-amber-400">
                Low Stock Inventory (≤ 5 remaining)
              </h2>
              {lowStockProducts.length === 0 ? (
                <p className="text-sm text-slate-500">
                  All products have sufficient stock levels.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {lowStockProducts.map((p) => (
                    <div
                      key={p.id}
                      className="bg-slate-950 border border-slate-800 p-4 rounded-lg flex justify-between items-center"
                    >
                      <div>
                        <h4 className="font-semibold text-white">{p.name}</h4>
                        <p className="text-xs text-slate-400">SKU: {p.sku}</p>
                      </div>
                      <span className="px-2.5 py-1 bg-amber-950 text-amber-400 border border-amber-800 rounded text-xs font-bold">
                        {p.stock} left
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
              <h2 className="p-4 text-md font-semibold border-b border-slate-800">
                Complete Sales Audit Trail
              </h2>
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-800/50 text-slate-400 uppercase text-xs">
                  <tr>
                    <th className="p-4">Transaction ID</th>
                    <th className="p-4">Product Name</th>
                    <th className="p-4">Quantity</th>
                    <th className="p-4">Total Amount</th>
                    <th className="p-4">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {loadingOverview ? (
                    <tr>
                      <td colSpan={5} className="p-4 text-center text-slate-500">
                        Loading reports...
                      </td>
                    </tr>
                  ) : sales.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-4 text-center text-slate-500">
                        No sales transactions recorded.
                      </td>
                    </tr>
                  ) : (
                    sales.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-800/40">
                        <td className="p-4 font-mono text-xs text-slate-500">{s.id}</td>
                        <td className="p-4 font-medium text-white">{s.product_name}</td>
                        <td className="p-4">{s.quantity}</td>
                        <td className="p-4 text-emerald-400 font-semibold">
                          ₱{Number(s.total_price).toFixed(2)}
                        </td>
                        <td className="p-4 text-slate-400">
                          {new Date(s.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2, 3, 4: REPORTS MODULE PART 2 */}
        {activeTab !== 'overview' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-xl space-y-6 print:bg-white print:border-none print:shadow-none">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-white print:text-black">
                  {activeTab === 'top-customers' && 'Top Customers by Sales'}
                  {activeTab === 'top-products' && 'Top Products by Sales Amount'}
                  {activeTab === 'top-sales' && 'Top Sales'}
                </h2>
                <p className="text-xs text-slate-400 print:text-gray-600">
                  Period: {fromDate} to {toDate} | Top {topN}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4 bg-slate-950 p-4 rounded-lg border border-slate-800 print:hidden">
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">From</label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="bg-slate-900 border border-slate-700 text-white rounded px-3 py-1.5 text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">To</label>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="bg-slate-900 border border-slate-700 text-white rounded px-3 py-1.5 text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Top N</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={topN}
                    onChange={(e) => setTopN(Math.max(1, Number(e.target.value)))}
                    className="bg-slate-900 border border-slate-700 text-white rounded px-3 py-1.5 text-sm w-24 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrintOrPDF}
                  className="bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 px-4 py-1.5 rounded text-sm font-medium transition"
                >
                  Print
                </button>
                <button
                  onClick={handlePrintOrPDF}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded text-sm font-medium transition"
                >
                  Save as PDF
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-300 print:text-black">
                <thead className="bg-slate-800/60 text-slate-400 uppercase text-xs print:bg-gray-100 print:text-gray-700">
                  <tr>
                    <th className="p-4">Rank</th>
                    {activeTab === 'top-customers' && (
                      <>
                        <th className="p-4">Cust No</th>
                        <th className="p-4">Customer Name</th>
                        <th className="p-4 text-right">Total Sales</th>
                      </>
                    )}
                    {activeTab === 'top-products' && (
                      <>
                        <th className="p-4">Prod Code</th>
                        <th className="p-4">Description</th>
                        <th className="p-4 text-center">Qty Sold</th>
                        <th className="p-4 text-right">Sales Amount</th>
                      </>
                    )}
                    {activeTab === 'top-sales' && (
                      <>
                        <th className="p-4">Trans No</th>
                        <th className="p-4">Date</th>
                        <th className="p-4">Customer</th>
                        <th className="p-4">Employee</th>
                        <th className="p-4 text-right">Total</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 print:divide-gray-300">
                  {loadingPart2 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-500">
                        Loading report data...
                      </td>
                    </tr>
                  ) : activeTab === 'top-customers' ? (
                    topCustomers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-6 text-center text-slate-500">
                          No customer sales found for this date range.
                        </td>
                      </tr>
                    ) : (
                      topCustomers.map((row, idx) => (
                        <tr key={row.custNo} className="hover:bg-slate-800/40">
                          <td className="p-4 font-bold text-white print:text-black">{idx + 1}</td>
                          <td className="p-4 font-mono text-xs">{row.custNo}</td>
                          <td className="p-4 font-medium text-white print:text-black">
                            {row.custName}
                          </td>
                          <td className="p-4 text-right font-semibold text-emerald-400 print:text-black">
                            ₱{row.totalSales.toFixed(2)}
                          </td>
                        </tr>
                      ))
                    )
                  ) : activeTab === 'top-products' ? (
                    topProducts.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-slate-500">
                          No product sales found for this date range.
                        </td>
                      </tr>
                    ) : (
                      topProducts.map((row, idx) => (
                        <tr key={row.prodCode} className="hover:bg-slate-800/40">
                          <td className="p-4 font-bold text-white print:text-black">{idx + 1}</td>
                          <td className="p-4 font-mono text-xs">{row.prodCode}</td>
                          <td className="p-4 font-medium text-white print:text-black">
                            {row.description}
                          </td>
                          <td className="p-4 text-center">{row.qtySold}</td>
                          <td className="p-4 text-right font-semibold text-emerald-400 print:text-black">
                            ₱{row.salesAmount.toFixed(2)}
                          </td>
                        </tr>
                      ))
                    )
                  ) : topSales.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-500">
                        No sales transactions found for this date range.
                      </td>
                    </tr>
                  ) : (
                    topSales.map((row, idx) => (
                      <tr key={row.transNo} className="hover:bg-slate-800/40">
                        <td className="p-4 font-bold text-white print:text-black">{idx + 1}</td>
                        <td className="p-4 font-mono text-xs">{row.transNo}</td>
                        <td className="p-4">{row.salesDate}</td>
                        <td className="p-4 font-medium text-white print:text-black">
                          {row.customer}
                        </td>
                        <td className="p-4">{row.employee}</td>
                        <td className="p-4 text-right font-semibold text-emerald-400 print:text-black">
                          ₱{row.total.toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}