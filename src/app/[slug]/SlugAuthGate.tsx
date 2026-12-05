'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useActionState } from 'react'
import { signIn, signUp } from '@/lib/actions/auth'
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  User,
  Loader2,
  CalendarCheck,
} from 'lucide-react'

type AuthState = { error: string } | undefined

interface SlugAuthGateProps {
  slug: string
  businessName: string
}

export function SlugAuthGate({ slug, businessName }: SlugAuthGateProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [showPassword, setShowPassword] = useState(false)

  const [loginState, loginAction, loginPending] = useActionState<AuthState, FormData>(
    signIn,
    undefined
  )
  const [registerState, registerAction, registerPending] = useActionState<AuthState, FormData>(
    signUp,
    undefined
  )

  const next = `/${slug}`

  const inputClass =
    'w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm'

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="bg-blue-50 border-b border-blue-100 px-6 py-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center shrink-0 mt-0.5">
          <CalendarCheck className="w-5 h-5 text-blue-600" />
        </div>
        <div>
          <h2 className="text-base font-bold text-blue-900">Agendar uma consulta</h2>
          <p className="text-blue-600 text-xs mt-0.5">
            Entre ou crie sua conta para agendar com <strong>{businessName}</strong>
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-100">
        <button
          type="button"
          onClick={() => setTab('login')}
          className={`flex-1 py-3 text-sm font-semibold transition-colors ${
            tab === 'login'
              ? 'text-blue-600 border-b-2 border-blue-600 bg-white'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          Entrar
        </button>
        <button
          type="button"
          onClick={() => setTab('register')}
          className={`flex-1 py-3 text-sm font-semibold transition-colors ${
            tab === 'register'
              ? 'text-blue-600 border-b-2 border-blue-600 bg-white'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          Criar conta
        </button>
      </div>

      <div className="p-6">
        {/* ── LOGIN TAB ── */}
        {tab === 'login' && (
          <>
            {loginState?.error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-100 text-red-600 text-sm">
                {loginState.error}
              </div>
            )}
            <form action={loginAction} className="space-y-4">
              <input type="hidden" name="next" value={next} />

              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="voce@email.com"
                    className={inputClass + ' pl-10'}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className={inputClass + ' pl-10 pr-10'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loginPending}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-xl transition-colors text-sm"
              >
                {loginPending && <Loader2 className="w-4 h-4 animate-spin" />}
                {loginPending ? 'Entrando...' : 'Entrar e agendar'}
              </button>
            </form>

            <p className="mt-4 text-center text-xs text-slate-500">
              Não tem conta?{' '}
              <button
                type="button"
                onClick={() => setTab('register')}
                className="text-blue-600 hover:text-blue-700 font-medium"
              >
                Criar conta grátis
              </button>
            </p>
          </>
        )}

        {/* ── REGISTER TAB ── */}
        {tab === 'register' && (
          <>
            {registerState?.error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-100 text-red-600 text-sm">
                {registerState.error}
              </div>
            )}
            <form action={registerAction} className="space-y-4">
              <input type="hidden" name="next" value={next} />

              <div>
                <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Nome completo
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="reg-name"
                    name="name"
                    type="text"
                    required
                    autoComplete="name"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Seu nome completo"
                    className={inputClass + ' pl-10'}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="reg-email"
                    name="email"
                    type="text"
                    inputMode="email"
                    required
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="voce@email.com"
                    className={inputClass + ' pl-10'}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    id="reg-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    minLength={6}
                    placeholder="Mínimo 6 caracteres"
                    className={inputClass + ' pl-10 pr-10'}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={registerPending}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-2.5 rounded-xl transition-colors text-sm"
              >
                {registerPending && <Loader2 className="w-4 h-4 animate-spin" />}
                {registerPending ? 'Criando conta...' : 'Criar conta e agendar'}
              </button>

              <p className="text-xs text-slate-400 text-center leading-snug">
                Ao criar conta você confirma que leu e aceita os <Link className="font-medium text-slate-500 underline hover:text-blue-600" href="/termos-de-uso">Termos de Uso</Link> e a <Link className="font-medium text-slate-500 underline hover:text-blue-600" href="/politica-de-privacidade">Política de Privacidade</Link>.
              </p>
            </form>

            <p className="mt-4 text-center text-xs text-slate-500">
              Já tem conta?{' '}
              <button
                type="button"
                onClick={() => setTab('login')}
                className="text-blue-600 hover:text-blue-700 font-medium"
              >
                Entrar
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  )
}
