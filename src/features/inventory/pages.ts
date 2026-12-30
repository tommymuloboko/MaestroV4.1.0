export const shopPages={shop:'Shop Management',profit:'Profitability',locations:'Warehouses'}
export const stockPages={product:'Product Catalogue',categories:'Categories & Subcategories',brands:'Brands',units:'Units of Measure',overview:'Stock Overview',movements:'Stock Movements',transfer:'Stock Transfers',adjust:'Stock Adjustments',count:'Stock Take',expiry:'Expiry & Batch Tracking',price:'Price Management'}
export const buyingPages={supplier:'Suppliers',request:'Purchase Requisitions',rfq:'Requests for Quotation',quote:'Supplier Quotations',order:'Purchase Orders',expected:'Expected Deliveries',receive:'Goods Received Notes',invoice:'Supplier Invoices',return:'Purchase Returns',payment:'Supplier Payments'}
export const titles:Record<string,string>={...shopPages,...stockPages,...buyingPages,incoming:'Transfer received',sale:'POS sale'}
export const url=(key:string)=>'/inventory/'+key
