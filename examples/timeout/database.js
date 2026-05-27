const { MicroService } = require('../../')

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

const database = new MicroService('tcp://localhost:3000', 'tcp://localhost:4000', 'Database')

database.on('on_connect', () => {
    console.log('### on_connect ###')
})

// resolves normally
database.on('save_data', async (service, data) => {
    console.log(`### action::save_data from ${service}:`, data)
    return { status: 'saved' }
})

// raises a remote exception
database.on('error_save_data', async (service, data) => {
    throw new Error('simulated database error')
})

// takes longer than the caller's timeout (5s > 3s)
database.on('timeout_save_data', async (service, data) => {
    await sleep(5000)
    return { status: 'saved' }
})

database.start()
