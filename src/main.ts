import { mount } from 'svelte'
import './style.css'
import '@/lib/platform'
import App from './App.svelte'

mount(App, { target: document.getElementById('app')! })
