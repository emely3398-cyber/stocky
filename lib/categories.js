import { query } from '@/lib/db'

// Resolves the category for a product write.
// Prefers categoryId (the source of truth) and falls back to a category name,
// creating the category if it does not exist yet.
export async function resolveCategory({ categoryId, category } = {}) {
  if (categoryId !== undefined && categoryId !== null && categoryId !== '') {
    const id = Number(categoryId)
    if (!Number.isInteger(id) || id <= 0) {
      throw Object.assign(new Error('Invalid category id'), { status: 400 })
    }

    const result = await query('SELECT id, name FROM categories WHERE id = $1', [id])
    if (result.rows.length === 0) {
      throw Object.assign(new Error('Category not found'), { status: 400 })
    }
    return result.rows[0]
  }

  const name = String(category || '').trim() || 'Periféricos'

  const existing = await query(
    'SELECT id, name FROM categories WHERE lower(name) = lower($1)',
    [name]
  )
  if (existing.rows.length > 0) return existing.rows[0]

  const inserted = await query(
    `INSERT INTO categories (name) VALUES ($1)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, name`,
    [name]
  )
  return inserted.rows[0]
}
