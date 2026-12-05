'use client'

import { useEffect, useState } from 'react'
import { Check, KeyRound, Mail, ShieldCheck, UserPlus, UserRound, X } from 'lucide-react'
import { api } from '@/lib/api-client'

const roleLabel = (role) => (role === 'admin' ? 'Administrador' : 'Empleado')
const initials = (name) =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase()

export function UsersSection({ currentUser }) {
  const [users, setUsers] = useState([])
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'employee' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    api.users
      .getAll()
      .then((list) => {
        if (active) setUsers(list)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'No se pudieron cargar los usuarios.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const update = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }))
    setError('')
    setNotice('')
  }

  async function createUser(event) {
    event.preventDefault()
    setError('')
    setNotice('')

    if (!form.name.trim() || !form.email.trim() || !form.password) {
      return setError('Completa el nombre, el correo y la contraseña.')
    }
    if (form.password.length < 8) {
      return setError('La contraseña debe tener al menos 8 caracteres.')
    }

    setSaving(true)
    try {
      const created = await api.users.create({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      })
      setUsers((current) => [...current, created])
      setForm({ name: '', email: '', password: '', role: 'employee' })
      setNotice('Usuario creado correctamente.')
    } catch (requestError) {
      setError(requestError.message || 'No se pudo crear el usuario.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(user) {
    setError('')
    setNotice('')
    try {
      const updated = await api.users.update(user.id, { active: !user.active })
      setUsers((current) => current.map((item) => (item.id === updated.id ? updated : item)))
      setNotice(updated.active ? 'Usuario activado.' : 'Usuario desactivado.')
    } catch (requestError) {
      setError(requestError.message || 'No se pudo actualizar el usuario.')
    }
  }

  async function changeRole(user, role) {
    setError('')
    setNotice('')
    try {
      const updated = await api.users.update(user.id, { role })
      setUsers((current) => current.map((item) => (item.id === updated.id ? updated : item)))
      setNotice(`Rol actualizado a ${roleLabel(role)}.`)
    } catch (requestError) {
      setError(requestError.message || 'No se pudo actualizar el rol.')
    }
  }

  return (
    <div className="users-layout">
      <section className="panel users-create-panel">
        <div className="panel-heading">
          <div>
            <h2>Crear usuario</h2>
            <p>Asigna un rol de administrador o empleado.</p>
          </div>
          <span className="settings-card-icon"><UserPlus size={18} /></span>
        </div>
        <form className="users-form" onSubmit={createUser}>
          <label>
            Nombre completo
            <span className="user-input">
              <UserRound size={15} />
              <input
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                placeholder="Ej. Carlos Méndez"
                autoComplete="off"
                maxLength={120}
              />
            </span>
          </label>
          <label>
            Correo electrónico
            <span className="user-input">
              <Mail size={15} />
              <input
                type="email"
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                placeholder="empleado@empresa.com"
                autoComplete="off"
                maxLength={255}
              />
            </span>
          </label>
          <label>
            Contraseña temporal
            <span className="user-input">
              <KeyRound size={15} />
              <input
                type="password"
                value={form.password}
                onChange={(event) => update('password', event.target.value)}
                placeholder="Mínimo 8 caracteres"
                autoComplete="new-password"
                maxLength={72}
              />
            </span>
          </label>
          <label>
            Rol
            <select value={form.role} onChange={(event) => update('role', event.target.value)}>
              <option value="employee">Empleado</option>
              <option value="admin">Administrador</option>
            </select>
          </label>

          {error && <div className="users-error" role="alert">{error}</div>}
          {notice && <div className="users-notice" role="status"><Check size={14} /> {notice}</div>}

          <button className="button-primary users-submit" type="submit" disabled={saving}>
            {saving ? 'Creando...' : 'Crear usuario'}
          </button>
        </form>
      </section>

      <section className="panel users-list-panel">
        <div className="panel-heading">
          <div>
            <h2>Usuarios del sistema</h2>
            <p>{loading ? 'Cargando usuarios...' : `${users.length} cuenta(s) registrada(s).`}</p>
          </div>
          <span className="settings-card-icon"><ShieldCheck size={18} /></span>
        </div>
        <div className="users-list">
          {users.map((user) => {
            const isCurrent = Number(user.id) === Number(currentUser?.id)
            return (
              <article className={`user-card ${user.active ? '' : 'user-inactive'}`} key={user.id}>
                <span className={`user-avatar role-${user.role}`}>{initials(user.name)}</span>
                <div className="user-copy">
                  <strong>{user.name}{isCurrent ? ' · Tú' : ''}</strong>
                  <small>{user.email}</small>
                  <span className={`user-role role-${user.role}`}>{roleLabel(user.role)}</span>
                </div>
                <div className="user-actions">
                  <select
                    className="user-role-select"
                    value={user.role}
                    onChange={(event) => changeRole(user, event.target.value)}
                    disabled={isCurrent}
                    aria-label={`Rol de ${user.name}`}
                    title={isCurrent ? 'No puedes cambiar tu propio rol' : 'Cambiar rol'}
                  >
                    <option value="employee">Empleado</option>
                    <option value="admin">Administrador</option>
                  </select>
                  <span className={`user-status ${user.active ? 'is-active' : ''}`}>
                    {user.active ? 'Activo' : 'Inactivo'}
                  </span>
                  <button
                    type="button"
                    className="button-quiet user-toggle"
                    onClick={() => toggleActive(user)}
                    disabled={isCurrent}
                    title={isCurrent ? 'No puedes desactivar tu propia cuenta' : undefined}
                  >
                    {user.active ? <X size={14} /> : <Check size={14} />}
                    {user.active ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              </article>
            )
          })}
          {!loading && users.length === 0 && (
            <div className="users-empty">
              <UserRound size={22} />
              <strong>Sin usuarios</strong>
              <span>Crea el primer usuario con el formulario.</span>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
