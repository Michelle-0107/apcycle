export type Role = 'Campus User' | 'Collector' | 'Technician' | 'Admin'

export type AuthView =
  | 'login'
  | 'register'
  | 'verify-email'
  | 'activate'
  | 'forgot'
  | 'inbox'
  | 'reset'
  | 'reset-success'

export * from './domain'
