const zmq = require('zeromq')
const { randomUUID } = require('crypto')

const EVENT_NAMES = ['on_connect', 'on_new_service', 'on_response', 'on_broadcast']

class MicroService {
    constructor(senderEndpoint, receiverEndpoint, name, debug = false) {
        this.name = name
        this._debug = debug
        this._actions = {}
        this._tasks = []
        this._events = {}
        this._requests = {}

        this.sender = zmq.socket('push')
        this.sender.connect(receiverEndpoint)

        this.receiver = zmq.socket('sub')
        this.receiver.connect(senderEndpoint)
        this.receiver.subscribe('')

        this.receiver.on('message', (msg) => this._execute(msg))
    }

    _log(msg) {
        if (this._debug) console.log(`[${this.name}] ${msg}`)
    }

    // Register an action handler or event hook.
    // Event names: on_connect, on_new_service, on_response, on_broadcast
    on(name, fn) {
        if (EVENT_NAMES.includes(name)) {
            this._events[name] = fn
        } else {
            this._actions[name] = fn
        }
    }

    // Register a background task. Called once when start() is invoked.
    task(fn) {
        this._tasks.push(fn)
    }

    // Announce this service to the broker and start all registered tasks.
    start() {
        const actions = Object.keys(this._actions)
        this._log(`load actions: ${JSON.stringify(actions)}`)
        this._log(`load tasks: ${this._tasks.length}`)
        this.sender.send('<r>:' + JSON.stringify({ s: this.name, a: actions }))
        this._tasks.forEach(fn => fn())
    }

    // Broadcast a message to all connected services.
    sendBroadcast(data) {
        this.sender.send('<b>:' + JSON.stringify({ s: this.name, d: data }))
    }

    // Send a direct response to a service (fire-and-forget; triggers on_response on the other side).
    response(service, data) {
        this.sender.send(service + ':' + JSON.stringify({ s: this.name, d: data }))
    }

    // Call a remote action and return a Promise that resolves with the action's return value.
    // If timeout (seconds) is set, the Promise rejects with TimeoutError if no response arrives in time.
    request_action(action, data, timeout = null) {
        const requestId = randomUUID().replace(/-/g, '')
        const payload = JSON.stringify({
            s: this.name,
            d: data,
            areq: { i: requestId, timeout }
        })

        const promise = new Promise((resolve, reject) => {
            const entry = { resolve, reject, timer: null }

            if (timeout !== null) {
                entry.timer = setTimeout(() => {
                    delete this._requests[requestId]
                    const err = new Error('Request timed out')
                    err.name = 'TimeoutError'
                    reject(err)
                }, timeout * 1000)
            }

            this._requests[requestId] = entry
        })

        this.sender.send(action + ':' + payload)
        return promise
    }

    _emit(event, ...args) {
        if (event in this._events) {
            this._events[event](...args)
        }
    }

    // Handle an incoming async request: run the action and send back <ares>:.
    async _request_action(requestId, timeout, fn, service, data) {
        let result = null
        let error = {}

        try {
            if (timeout !== null) {
                result = await Promise.race([
                    fn(service, data),
                    new Promise((_, reject) =>
                        setTimeout(() => {
                            const err = new Error('Action execution timed out')
                            err.name = 'TimeoutError'
                            reject(err)
                        }, timeout * 1000)
                    )
                ])
            } else {
                result = await fn(service, data)
            }
        } catch (e) {
            error = { type: e.name || e.constructor.name, error: e.message }
        } finally {
            const payload = JSON.stringify({
                s: this.name,
                d: result,
                ares: { i: requestId, error }
            })
            this.sender.send('<ares>:' + payload)
        }
    }

    // Resolve or reject a pending request_action Promise.
    _response_action(requestId, data, error) {
        const entry = this._requests[requestId]
        if (!entry) return

        delete this._requests[requestId]
        if (entry.timer) clearTimeout(entry.timer)

        if (error && Object.keys(error).length > 0) {
            const err = new Error(error.error)
            err.name = error.type
            entry.reject(err)
        } else {
            entry.resolve(data)
        }
    }

    _execute(msg) {
        try {
            const message = msg.toString()

            if (message.startsWith('<r>:')) {
                const payload = JSON.parse(message.slice(4))
                if (payload.s === this.name) {
                    this._log('connected to broker')
                    this._emit('on_connect')
                } else {
                    this._log(`new service: ${payload.s} actions: ${JSON.stringify(payload.a)}`)
                    this._emit('on_new_service', payload.s, payload.a)
                }
            }

            else if (message.startsWith('<b>:')) {
                const payload = JSON.parse(message.slice(4))
                if (payload.s !== this.name) {
                    this._log(`broadcast from ${payload.s}`)
                    this._emit('on_broadcast', payload.s, payload.d)
                }
            }

            else if (message.startsWith('<ares>:')) {
                const payload = JSON.parse(message.slice(7))
                if (payload.s !== this.name) {
                    this._log(`async response from ${payload.s} id: ${payload.ares.i}`)
                    this._response_action(payload.ares.i, payload.d, payload.ares.error)
                }
            }

            else if (message.startsWith(this.name + ':')) {
                const pos = message.indexOf(':')
                const payload = JSON.parse(message.slice(pos + 1))
                this._log(`response from ${payload.s}`)
                this._emit('on_response', payload.s, payload.d)
            }

            else {
                const pos = message.indexOf(':')
                const action = message.slice(0, pos)
                const payload = JSON.parse(message.slice(pos + 1))
                const areq = payload.areq || null

                if (action in this._actions) {
                    this._log(`action: ${action} from ${payload.s}`)
                    if (areq !== null) {
                        this._request_action(areq.i, areq.timeout, this._actions[action], payload.s, payload.d)
                    } else {
                        this._actions[action](payload.s, payload.d)
                    }
                }
            }
        } catch (e) {
            console.error('fail to decode message:', e)
        }
    }
}

module.exports = MicroService
