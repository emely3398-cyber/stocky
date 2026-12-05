'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Boxes, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { api } from '@/lib/api-client'

export default function LoginForm({ needsSetup }) {
  const router = useRouter()
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const update = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }))
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    setError('')

    if (needsSetup && !form.name.trim()) {
      return setError('Escribe el nombre del administrador.')
    }
    if (!form.email.trim() || !form.password) {
      return setError('Completa el correo y la contraseña.')
    }
    if (needsSetup && form.password !== form.confirm) {
      return setError('Las contraseñas no coinciden.')
    }

    setSubmitting(true)
    try {
      if (needsSetup) {
        await api.auth.setup({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
        })
      } else {
        await api.auth.login(form.email.trim(), form.password)
      }
      router.replace('/')
      router.refresh()
    } catch (requestError) {
      setError(requestError.message || 'No se pudo iniciar sesión.')
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-glow auth-glow-one" aria-hidden="true" />
      <div className="auth-glow auth-glow-two" aria-hidden="true" />
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand">
          <span className="brand-mark"><Boxes size={20} /></span>
          <span>STOCKLY<small>INVENTORY SYSTEM</small></span>
        </div>

        <div className="auth-heading">
          <span className="eyebrow">{needsSetup ? 'CONFIGURACIÓN INICIAL' : 'ACCESO SEGURO'}</span>
          <h1 id="auth-title">{needsSetup ? 'Crea tu administrador' : 'Bienvenido de nuevo'}</h1>
          <p>
            {needsSetup
              ? 'Este será el primer usuario con permisos para administrar el inventario y crear empleados.'
              : 'Ingresa con tu cuenta para continuar administrando el inventario.'}
          </p>
        </div>

        <form className="auth-form" onSubmit={submit} autoComplete="on">
          {needsSetup && (
            <label>
              Nombre del administrador
              <span className="auth-input">
                <UserRound size={16} />
                <input
                  autoFocus
                  name="name"
                  value={form.name}
                  onChange={(event) => update('name', event.target.value)}
                  placeholder="Ej. María García"
                  autoComplete="name"
                  maxLength={120}
                />
              </span>
            </label>
          )}

          <label>
            Correo electrónico
            <span className="auth-input">
              <Mail size={16} />
              <input
                autoFocus={!needsSetup}
                type="email"
                name="email"
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                placeholder="nombre@empresa.com"
                autoComplete="email"
                maxLength={255}
              />
            </span>
          </label>

          <label>
            Contraseña
            <span className="auth-input">
              <LockKeyhole size={16} />
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                value={form.password}
                onChange={(event) => update('password', event.target.value)}
                placeholder={needsSetup ? 'Mínimo 8 caracteres' : 'Tu contraseña'}
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                maxLength={72}
              />
              <button
                type="button"
                className="auth-eye"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>

          {needsSetup && (
            <label>
              Confirmar contraseña
              <span className="auth-input">
                <LockKeyhole size={16} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="confirm"
                  value={form.confirm}
                  onChange={(event) => update('confirm', event.target.value)}
                  placeholder="Repite la contraseña"
                  autoComplete="new-password"
                  maxLength={72}
                />
              </span>
            </label>
          )}

          {error && <div className="auth-error" role="alert">{error}</div>}

          <button className="button-primary auth-submit" type="submit" disabled={submitting}>
            {submitting
              ? 'Procesando...'
              : needsSetup
                ? 'Crear administrador'
                : 'Iniciar sesión'}
          </button>
        </form>

        <div className="auth-security">
          <ShieldCheck size={15} />
          <span>Contraseñas protegidas con bcrypt y sesiones con cookies HttpOnly.</span>
        </div>
      </section>
    </main>
  )
}
