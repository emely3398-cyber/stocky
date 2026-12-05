import { NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { resolveCategory } from '@/lib/categories'
import { AuthError, requireAdmin, requireUser } from '@/lib/auth'

// GET /api/products - List all products
export async function GET(request) {
  try {
    await requireUser()
    const { searchParams } = new URL(request.url)
    const categoryId = searchParams.get('categoryId')
    const category = searchParams.get('category')
    const search = searchParams.get('search')
    const sort = searchParams.get('sort')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')
    const offset = (page - 1) * limit

    // Build query. category_id is the source of truth; the category name is
    // only joined for display and backwards-compatible name filters.
    let queryText = `
      SELECT p.*, c.name AS category_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE 1=1
    `
    const params = []

    if (categoryId && categoryId !== 'all') {
      const parsedCategoryId = parseInt(categoryId, 10)
      if (!Number.isInteger(parsedCategoryId) || parsedCategoryId <= 0) {
        return NextResponse.json(
          { error: 'Category id must be a positive integer' },
          { status: 400 }
        )
      }
      queryText += ' AND p.category_id = $' + (params.length + 1)
      params.push(parsedCategoryId)
    } else if (category && category !== 'All categories' && category !== 'Todas las categorías') {
      queryText += ' AND lower(c.name) = lower($' + (params.length + 1) + ')'
      params.push(category)
    }

    if (search) {
      queryText += ' AND (p.name ILIKE $' + (params.length + 1) + ' OR p.sku ILIKE $' + (params.length + 1) + ')'
      params.push(`%${search}%`)
    }

    // Add sorting
    if (sort === 'price') {
      queryText += ' ORDER BY p.price ASC'
    } else if (sort === 'name') {
      queryText += ' ORDER BY p.name ASC'
    } else if (sort === 'stock') {
      queryText += ' ORDER BY p.stock ASC'
    } else {
      queryText += ' ORDER BY p.id ASC'
    }

    queryText += ' LIMIT $' + (params.length + 1) + ' OFFSET $' + (params.length + 2)
    params.push(limit, offset)

    const result = await query(queryText, params)

    // Get total count
    let countQueryText = `
      SELECT COUNT(*)
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE 1=1
    `
    const countParams = []

    if (categoryId && categoryId !== 'all') {
      countQueryText += ' AND p.category_id = $' + (countParams.length + 1)
      countParams.push(parseInt(categoryId, 10))
    } else if (category && category !== 'All categories' && category !== 'Todas las categorías') {
      countQueryText += ' AND lower(c.name) = lower($' + (countParams.length + 1) + ')'
      countParams.push(category)
    }

    if (search) {
      countQueryText += ' AND (p.name ILIKE $' + (countParams.length + 1) + ' OR p.sku ILIKE $' + (countParams.length + 1) + ')'
      countParams.push(`%${search}%`)
    }

    const countResult = await query(countQueryText, countParams)
    const total = parseInt(countResult.rows[0].count)

    return NextResponse.json({
      products: result.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('Error fetching products:', error)
    return NextResponse.json(
      { error: 'Failed to fetch products', details: error.message },
      { status: 500 }
    )
  }
}

// POST /api/products - Create a new product
export async function POST(request) {
  try {
    await requireAdmin()
    const body = await request.json()

    // Validate required fields
    if (!body.name || !body.sku) {
      return NextResponse.json(
        { error: 'Name and SKU are required fields' },
        { status: 400 }
      )
    }

    // Validate numeric fields
    if (body.price && isNaN(parseFloat(body.price))) {
      return NextResponse.json(
        { error: 'Price must be a valid number' },
        { status: 400 }
      )
    }

    if (body.stock && isNaN(parseInt(body.stock))) {
      return NextResponse.json(
        { error: 'Stock must be a valid integer' },
        { status: 400 }
      )
    }

    // Set default values
    const { name, sku, description, category, categoryId, price, cost, stock, min, icon, tone } = body

    const resolvedCategory = await resolveCategory({ categoryId, category })

    const result = await query(
      `WITH inserted AS (
         INSERT INTO products (name, sku, description, category_id, price, cost, stock, min_stock, icon, tone)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *
       )
       SELECT i.*, c.name AS category_name
       FROM inserted i
       LEFT JOIN categories c ON i.category_id = c.id`,
      [
        name,
        sku,
        description || null,
        resolvedCategory.id,
        parseFloat(price) || 0,
        parseFloat(cost) || null,
        parseInt(stock) || 0,
        parseInt(min) || 8,
        icon || 'Package',
        tone || 'violet',
      ]
    )

    return NextResponse.json({
      success: true,
      product: result.rows[0],
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('Error creating product:', error)
    return NextResponse.json(
      { error: 'Failed to create product', details: error.message },
      { status: error.status || 500 }
    )
  }
}
