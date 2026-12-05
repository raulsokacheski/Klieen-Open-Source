/**
 * Bootstrap do APK Capacitor (plain JS — sem bundler).
 * Fonte: copiado para www/ por scripts/sync-capacitor-env.mjs
 */
;(function () {
  const meta = window.__KLIEEN_ENV__ || {}
  const PREF_KEY = meta.preferenceKey || 'klieen_env_url'
  const LOCAL_IP_KEY = meta.localIpPrefKey || 'klieen_local_ip'
  const LOCAL_PORT_KEY = meta.localPortPrefKey || 'klieen_local_port'
  const INTRO_MAX_MS = 8000
  const INTRO_READY_MS = 2500
  const LOGO_HOLD_MS = meta.logoHoldMs || 1800
  const statusEl = document.getElementById('status')
  const bootMsg = document.getElementById('bootMsg')
  const picker = document.getElementById('picker')
  const boot = document.getElementById('boot')
  const intro = document.getElementById('intro')
  const introVideo = document.getElementById('introVideo')
  const introMark = document.getElementById('introMark')

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg || ''
  }

  async function go(url) {
    if (bootMsg) bootMsg.textContent = 'Conectando…'
    setStatus(url)
    hideIntro()
    await hideNativeSplash()
    window.location.replace(url)
  }

  /**
   * Entrada do app remoto em /login.
   * Sem sessão: fica no login. Com sessão: proxy redireciona para /home ou /b/dashboard.
   */
  function toAppEntryUrl(baseUrl) {
    try {
      var u = new URL(baseUrl)
      return u.origin + '/login'
    } catch {
      return String(baseUrl).replace(/\/+$/, '') + '/login'
    }
  }

  function isSavedEnvUrl(value) {
    return typeof value === 'string' && (value.indexOf('http://') === 0 || value.indexOf('https://') === 0)
  }

  function prefs() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Preferences
  }

  function appPlugin() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App
  }

  function splashPlugin() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SplashScreen
  }

  function hideNativeSplash() {
    return new Promise(function (resolve) {
      var attempts = 0
      function tryHide() {
        var Splash = splashPlugin()
        if (Splash && Splash.hide) {
          try {
            var result = Splash.hide({ fadeOutDuration: 0 })
            if (result && typeof result.then === 'function') {
              result.then(resolve).catch(resolve)
              return
            }
            resolve()
            return
          } catch {
            /* retry below */
          }
        }
        attempts += 1
        if (attempts < 40) {
          setTimeout(tryHide, 50)
          return
        }
        resolve()
      }
      tryHide()
    })
  }

  async function readPrefKey(key) {
    const p = prefs()
    if (p) {
      try {
        const { value } = await p.get({ key: key })
        return value
      } catch {
        /* fallthrough */
      }
    }
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }

  async function writePrefKey(key, value) {
    const p = prefs()
    if (p) {
      try {
        await p.set({ key: key, value: value })
        return
      } catch {
        /* fallthrough */
      }
    }
    try {
      localStorage.setItem(key, value)
    } catch {
      /* ignore */
    }
  }

  async function readPref() {
    return readPrefKey(PREF_KEY)
  }

  async function writePref(url) {
    return writePrefKey(PREF_KEY, url)
  }

  function clearLocalStorageBestEffort() {
    try {
      localStorage.clear()
      sessionStorage.clear()
    } catch {
      /* ignore */
    }
  }

  function hideIntro() {
    if (intro) intro.hidden = true
    if (introVideo) {
      try {
        introVideo.pause()
      } catch {
        /* ignore */
      }
    }
  }

  function waitForVideoReady(video) {
    return new Promise(function (resolve) {
      if (video.readyState >= 3) {
        resolve(true)
        return
      }
      var done = false
      function finish(ok) {
        if (done) return
        done = true
        clearTimeout(timer)
        video.removeEventListener('canplay', onReady)
        video.removeEventListener('loadeddata', onReady)
        video.removeEventListener('error', onError)
        resolve(ok)
      }
      function onReady() {
        finish(true)
      }
      function onError() {
        finish(false)
      }
      var timer = setTimeout(function () {
        finish(video.readyState >= 2)
      }, INTRO_READY_MS)
      video.addEventListener('canplay', onReady)
      video.addEventListener('loadeddata', onReady)
      video.addEventListener('error', onError)
      try {
        video.load()
      } catch {
        /* ignore */
      }
    })
  }

  function playLogoHold() {
    return new Promise(function (resolve) {
      if (!intro) {
        hideNativeSplash().then(resolve)
        return
      }

      var settled = false
      function finish() {
        if (settled) return
        settled = true
        hideNativeSplash().then(function () {
          hideIntro()
          resolve()
        })
      }

      intro.hidden = false
      if (intro) intro.classList.remove('playing')
      if (introMark) {
        introMark.style.opacity = '1'
        introMark.removeAttribute('aria-hidden')
      }

      setTimeout(finish, LOGO_HOLD_MS)
    })
  }

  function playIntro() {
    return new Promise(function (resolve) {
      if (!intro) {
        hideNativeSplash().then(resolve)
        return
      }

      var hasVideo = meta.hasIntroVideo === true && introVideo

      if (!hasVideo) {
        playLogoHold().then(resolve)
        return
      }

      var settled = false
      function finish(useLogoHold) {
        if (settled) return
        settled = true
        clearTimeout(timer)
        introVideo.removeEventListener('ended', onEnded)
        introVideo.removeEventListener('error', onError)
        if (useLogoHold) {
          playLogoHold().then(resolve)
          return
        }
        hideNativeSplash().then(function () {
          hideIntro()
          resolve()
        })
      }

      function onEnded() {
        finish(false)
      }

      function onError() {
        finish(true)
      }

      var timer = setTimeout(function () {
        finish(true)
      }, INTRO_MAX_MS)
      intro.hidden = false
      introVideo.muted = true
      introVideo.playsInline = true
      introVideo.setAttribute('muted', '')
      introVideo.setAttribute('playsinline', '')
      introVideo.addEventListener('ended', onEnded)
      introVideo.addEventListener('error', onError)

      waitForVideoReady(introVideo).then(function (ready) {
        if (settled) return
        if (!ready) {
          finish(true)
          return
        }

        try {
          introVideo.currentTime = 0
        } catch {
          /* ignore */
        }

        hideNativeSplash().then(function () {
          if (settled) return
          if (intro) intro.classList.add('playing')
          if (introMark) introMark.setAttribute('aria-hidden', 'true')

          var playPromise = introVideo.play()
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise.catch(function () {
              finish(true)
            })
          }
        })
      })
    })
  }

  function openPicker() {
    if (!meta.allowEnvPicker || !picker) return
    if (boot) boot.style.display = 'none'
    picker.classList.add('open')
  }

  function isValidIpv4(ip) {
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return false
    var parts = ip.split('.')
    for (var i = 0; i < parts.length; i += 1) {
      var n = parseInt(parts[i], 10)
      if (n < 0 || n > 255) return false
    }
    return true
  }

  function buildLocalUrl() {
    var ipEl = document.getElementById('localIp')
    var portEl = document.getElementById('localPort')
    var ip = (ipEl && ipEl.value ? ipEl.value : '').trim()
    var port = (portEl && portEl.value ? portEl.value : String(meta.defaultLocalPort || 3000)).trim()

    if (!isValidIpv4(ip)) {
      setStatus('Informe um IPv4 válido (ex.: 192.168.0.10).')
      return null
    }
    if (!/^\d{2,5}$/.test(port)) {
      setStatus('Porta inválida.')
      return null
    }
    var portNum = parseInt(port, 10)
    if (portNum < 1 || portNum > 65535) {
      setStatus('Porta deve ser entre 1 e 65535.')
      return null
    }
    return 'http://' + ip + ':' + port
  }

  async function connectLocal() {
    var url = buildLocalUrl()
    if (!url) return

    var ipEl = document.getElementById('localIp')
    var portEl = document.getElementById('localPort')
    await writePrefKey(LOCAL_IP_KEY, ipEl ? ipEl.value.trim() : '')
    await writePrefKey(LOCAL_PORT_KEY, portEl ? portEl.value.trim() : '')
    clearLocalStorageBestEffort()
    await writePref(url)
    go(toAppEntryUrl(url))
  }

  async function prefillLocalInputs() {
    var ipEl = document.getElementById('localIp')
    var portEl = document.getElementById('localPort')
    if (!ipEl || !portEl) return

    var savedIp = await readPrefKey(LOCAL_IP_KEY)
    var savedPort = await readPrefKey(LOCAL_PORT_KEY)
    var suggested = meta.suggestedLocalIp || ''

    if (savedIp && typeof savedIp === 'string') {
      ipEl.value = savedIp
    } else if (suggested && suggested !== '10.0.2.2') {
      ipEl.placeholder = suggested
    }

    portEl.value =
      savedPort && typeof savedPort === 'string'
        ? savedPort
        : String(meta.defaultLocalPort || 3000)
  }

  function setupPickerButtons() {
    if (!meta.allowEnvPicker || !picker) return

    document.getElementById('btnProd')?.addEventListener('click', async function () {
      clearLocalStorageBestEffort()
      await writePref(meta.defaultUrl)
      go(toAppEntryUrl(meta.defaultUrl))
    })

    document.getElementById('btnDev')?.addEventListener('click', async function () {
      var alt = meta.altUrl || 'https://dev.agenda.exemplo.com'
      clearLocalStorageBestEffort()
      await writePref(alt)
      go(toAppEntryUrl(alt))
    })

    document.getElementById('btnLocalConnect')?.addEventListener('click', function () {
      void connectLocal()
    })

    document.getElementById('btnLocalEmu')?.addEventListener('click', async function () {
      var emu = meta.localEmulatorUrl || 'http://10.0.2.2:3000'
      clearLocalStorageBestEffort()
      await writePref(emu)
      go(toAppEntryUrl(emu))
    })

    var ipEl = document.getElementById('localIp')
    var portEl = document.getElementById('localPort')
    if (ipEl) {
      ipEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') void connectLocal()
      })
    }
    if (portEl) {
      portEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') void connectLocal()
      })
    }
  }

  function lastEnvLabel(url) {
    if (url.indexOf('dev.') >= 0) return 'Dev'
    if (url.indexOf('10.0.2.2') >= 0) return 'Local (emulador)'
    if (url.indexOf('localhost') >= 0 || url.indexOf('127.0.0.1') >= 0) {
      return 'Local (localhost)'
    }
    if (/^https?:\/\/(\d{1,3}\.){3}\d{1,3}(:\d+)?/.test(url)) {
      return 'Local (' + url.replace(/^https?:\/\//, '') + ')'
    }
    if (url.indexOf('agenda.exemplo.com') >= 0) return 'Produção'
    return 'Outro'
  }

  function setupBackButton() {
    var App = appPlugin()
    if (!App || !App.addListener) return
    App.addListener('backButton', function () {
      App.exitApp()
    })
  }

  function setupEnvPickerEscapeHatch() {
    var badge = document.querySelector('.badge')
    if (!badge || !meta.allowEnvPicker) return
    var taps = 0
    var resetTimer
    badge.style.cursor = 'pointer'
    badge.title = 'Toque 3x para trocar ambiente'
    badge.addEventListener('click', function () {
      taps += 1
      clearTimeout(resetTimer)
      resetTimer = setTimeout(function () {
        taps = 0
      }, 1200)
      if (taps >= 3) {
        taps = 0
        openPicker()
      }
    })
  }

  function resolvePushPlugin() {
    var cap = window.Capacitor
    if (!cap) return null

    var fromPlugins = cap.Plugins && cap.Plugins.PushNotifications
    if (fromPlugins && typeof fromPlugins.requestPermissions === 'function') {
      return fromPlugins
    }

    if (typeof cap.registerPlugin === 'function') {
      try {
        var registered = cap.registerPlugin('PushNotifications')
        if (registered && typeof registered.requestPermissions === 'function') {
          return registered
        }
      } catch {
        /* bridge ainda carregando */
      }
    }

    return null
  }

  function waitForPushPlugin(timeoutMs) {
    timeoutMs = timeoutMs || 8000
    return new Promise(function (resolve) {
      var started = Date.now()
      function tick() {
        var plugin = resolvePushPlugin()
        if (plugin) {
          resolve(plugin)
          return
        }
        if (Date.now() - started >= timeoutMs) {
          resolve(null)
          return
        }
        setTimeout(tick, 50)
      }
      tick()
    })
  }

  var PENDING_FCM_KEY = 'klieen_pending_fcm_token'

  /** Pede permissão de notificação assim que o APK abre (antes do redirect ao /login). */
  async function requestPushPermissionEarly() {
    var Push = await waitForPushPlugin()
    if (!Push) return
    try {
      if (typeof Push.createChannel === 'function') {
        try {
          await Push.createChannel({
            id: 'klieen_bookings',
            name: 'Agendamentos',
            description: 'Solicitações e confirmações de agendamento',
            importance: 4,
          })
        } catch {
          /* canal já existe */
        }
      }
      await Push.requestPermissions()
    } catch {
      /* plugin indisponível */
    }
  }

  /**
   * Obtém token FCM cedo e guarda em Preferences antes do redirect.
   * Aguarda até ~6s — sem isso o listener morre ao sair do bootstrap local.
   */
  async function registerPushTokenEarly() {
    var Push = await waitForPushPlugin()
    if (!Push || typeof Push.register !== 'function') return

    return new Promise(function (resolve) {
      var settled = false
      function finish() {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve()
      }

      var timer = setTimeout(finish, 6000)

      if (typeof Push.addListener === 'function') {
        void Push.addListener('registration', function (token) {
          if (token && token.value) {
            void writePrefKey(PENDING_FCM_KEY, token.value).then(finish)
          }
        })
        void Push.addListener('registrationError', function () {
          finish()
        })
      }

      try {
        var reg = Push.register()
        if (reg && typeof reg.then === 'function') {
          reg.catch(finish)
        }
      } catch {
        finish()
      }
    })
  }

  async function main() {
    setupPickerButtons()
    setupBackButton()
    setupEnvPickerEscapeHatch()

    await requestPushPermissionEarly()
    await registerPushTokenEarly()

    var saved = await readPref()

    // APK com ambiente único (dev / prod): sempre direto ao /login, pula intro.
    if (!meta.allowEnvPicker && meta.defaultUrl && location.hash !== '#env') {
      await go(toAppEntryUrl(meta.defaultUrl))
      return
    }

    // APK local (seletor): reabertura no último ambiente salvo.
    if (isSavedEnvUrl(saved) && meta.allowEnvPicker && location.hash !== '#env') {
      await go(toAppEntryUrl(saved))
      return
    }

    if (location.hash === '#env') {
      hideIntro()
      await hideNativeSplash()
    } else {
      await playIntro()
    }

    if (meta.allowEnvPicker) {
      await prefillLocalInputs()
      if (isSavedEnvUrl(saved) && statusEl) {
        statusEl.textContent = 'Última vez: ' + lastEnvLabel(saved)
      }
      openPicker()
      return
    }

    if (bootMsg) bootMsg.textContent = 'URL não configurada.'
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', main)
  } else {
    main()
  }
})()
