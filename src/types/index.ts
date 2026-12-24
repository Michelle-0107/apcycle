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

export type CampusPage =
  | 'Dashboard'
  | 'Book Slot'
  | 'Live Queue'
  | 'My Items'
  | 'Rewards'
  | 'Leaderboard'
  | 'Guide'
  | 'Profile'
  | 'Notifications'

export * from './domain'
