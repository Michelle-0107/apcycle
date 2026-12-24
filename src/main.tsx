import React from 'react'
import ReactDOM from 'react-dom/client'
import { installDemoClock } from './lib/demoClock'
import App from './App'
import './index.css'

installDemoClock()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
