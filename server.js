#!/usr/bin/env node
const zmq = require('zeromq')
const { program } = require('commander')

class Server {
    constructor(senderEndpoint, receiverEndpoint, debug = false) {
        this._debug = debug

        this.receiver = zmq.socket('pull')
        this.receiver.bind(receiverEndpoint)

        this.sender = zmq.socket('pub')
        this.sender.bind(senderEndpoint)

        this.receiver.on('message', (msg) => {
            if (this._debug) {
                console.log(`[server] received: ${msg.toString()}`)
            }
            this.sender.send(msg)
        })

        console.log(`[server] sender bound to ${senderEndpoint}`)
        console.log(`[server] receiver bound to ${receiverEndpoint}`)
    }
}

module.exports = Server

if (require.main === module) {
    program
        .name('nodefase')
        .description('nodefase broker server')
        .option('-s, --sender-endpoint <endpoint>', 'PUB endpoint', 'tcp://0.0.0.0:3000')
        .option('-r, --receiver-endpoint <endpoint>', 'PULL endpoint', 'tcp://0.0.0.0:4000')
        .option('-d, --debug', 'enable verbose message logging', false)
        .parse()

    const opts = program.opts()
    new Server(opts.senderEndpoint, opts.receiverEndpoint, opts.debug)
}
