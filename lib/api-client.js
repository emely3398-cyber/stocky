// API client utility for Next.js API routes.
// It adapts PostgreSQL snake_case columns to the camelCase shape used by the UI.

const API_BASE_URL = '/api'

class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

// Convert a database row into the shape the components expect
function toProduct(row) {
  if (!row) return null
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description || '',
    category: row.category_name || '',
    categoryId: row.category_id == null ? null : Number(row.category_id),
    price: Number(row.price),
    cost: row.cost == null ? '' : Number(row.cost),
    stock: Number(row.stock),
    min: Number(row.min_stock),
    icon: row.icon || 'Package',
    tone: row.tone || 'violet',
  }
}

// Convert a movement row into the shape the components expect
function toMovement(row) {
  if (!row) return null
  return {
    id: row.id,
    productId: row.product_id,
    type: row.type,
    quantity: Number(row.quantity),
    date: row.date,
    reason: row.reason || '',
    supplier: row.supplier || '',
    reference: row.reference || '',
    responsible: row.responsible || '',
    notes: row.notes || '',
    previousStock: Number(row.previous_stock),
    resultingStock: Number(row.resulting_stock),
    productName: row.product_name || '',
    sku: row.product_sku || '',
    createdAt: row.created_at,
  }
}

async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`

  const defaultOptions = {
    headers: { 'Content-Type': 'application/json' },
  }

  const config = { ...defaultOptions, ...options }
  config.headers = { ...defaultOptions.headers, ...options.headers }

  let response
  try {
    response = await fetch(url, config)
  } catch (error) {
    throw new ApiError(`Network error: ${error.message}`, 0, { originalError: error })
  }

  let data
  const contentType = response.headers.get('content-type')
  if (contentType && contentType.includes('application/json')) {
    data = await response.json()
  } else {
    data = await response.text()
  }

  if (!response.ok) {
    // Expired or revoked sessions should send the user back to the login
    // screen instead of leaving the app open with empty data.
    if (
      response.status === 401 &&
      typeof window !== 'undefined' &&
      window.location.pathname !== '/login'
    ) {
      window.location.href = '/login'
    }

    throw new ApiError(
      data?.error || `HTTP error! status: ${response.status}`,
      response.status,
      data
    )
  }

  return data
}

export const api = {
  auth: {
    status: () => apiRequest('/auth/status'),
    login: (email, password) =>
      apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    setup: (data) =>
      apiRequest('/auth/setup', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  },

  users: {
    getAll: async () => {
      const response = await apiRequest('/users')
      return response.users || []
    },
    create: async (data) => {
      const response = await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify(data),
      })
      return response.user
    },
    update: async (id, data) => {
      const response = await apiRequest(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      })
      return response.user
    },
  },

  products: {
    getAll: async (params) => {
      const searchParams = new URLSearchParams()
      if (params) {
        Object.entries(params).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            searchParams.append(key, value.toString())
          }
        })
      }
      const queryString = searchParams.toString()
      const response = await apiRequest(`/products${queryString ? '?' + queryString : ''}`)
      return {
        products: (response.products || []).map(toProduct),
        pagination: response.pagination,
      }
    },

    create: async (data) => {
      const response = await apiRequest('/products', {
        method: 'POST',
        body: JSON.stringify(data),
      })
      return toProduct(response.product)
    },

    update: async (id, data) => {
      const response = await apiRequest(`/products/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      })
      return toProduct(response.product)
    },

    delete: (id) => apiRequest(`/products/${id}`, { method: 'DELETE' }),
  },

  categories: {
    getAll: async () => {
      const response = await apiRequest('/categories')
      const rows = Array.isArray(response) ? response : response.categories || []
      return rows
        .map((row) =>
          typeof row === 'string'
            ? { id: null, name: row }
            : { id: row.id == null ? null : Number(row.id), name: row.name }
        )
        .filter((category) => Boolean(category.name))
    },

    create: async (name) => {
      const response = await apiRequest('/categories', {
        method: 'POST',
        body: JSON.stringify({ name }),
      })
      const category = response.category
      return {
        id: category?.id == null ? null : Number(category.id),
        name: category?.name || name,
      }
    },
  },

  movements: {
    getAll: async (params = {}) => {
      const searchParams = new URLSearchParams()
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          searchParams.append(key, value.toString())
        }
      })
      const queryString = searchParams.toString()
      const response = await apiRequest(`/movements${queryString ? '?' + queryString : ''}`)
      return {
        movements: (response.movements || []).map(toMovement),
        pagination: response.pagination,
      }
    },

    create: async (data) => {
      const response = await apiRequest('/movements', {
        method: 'POST',
        body: JSON.stringify(data),
      })
      return {
        ...toMovement(response.movement),
        newStock: Number(response.newStock),
      }
    },
  },
}

export { ApiError }
