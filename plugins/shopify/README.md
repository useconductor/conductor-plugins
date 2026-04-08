# Shopify Plugin

Manage Shopify products, orders, customers, and inventory from Conductor.

## Setup

1. In your Shopify Admin, go to **Apps** → **Develop apps** and create a custom app.
2. Under **Configuration**, grant the Admin API scopes you need (at minimum `read_products`, `read_orders`, `read_customers`).
3. Install the app and copy the **Admin API access token**.
4. Configure the plugin:

```bash
conductor config set shopify access_token YOUR_ACCESS_TOKEN
conductor config set shopify shop_domain your-store.myshopify.com
```

## Available Tools

| Tool | Description |
|------|-------------|
| `shopify_list_products` | List products with optional search |
| `shopify_get_product` | Get product details and variants |
| `shopify_list_orders` | List orders with optional filters |
| `shopify_get_order` | Get details for a specific order |
| `shopify_list_customers` | List customers |
| `shopify_get_customer` | Get customer details |
| `shopify_inventory_levels` | Check inventory levels |
| `shopify_list_fulfillments` | List fulfillments for an order |
| `shopify_create_fulfillment` | Create a fulfillment |
| `shopify_metafields` | Get store metafields |
