const { MicroService } = require('../../')

const database = new MicroService('tcp://localhost:3000', 'tcp://localhost:4000', 'Database')

database.on('on_connect', () => {
    console.log('### on_connect ###')
    database.sendBroadcast({ message: 'database service is online' })
})

database.on('on_new_service', (service, actions) => {
    console.log(`### on_new_service ### service: ${service} - actions: ${JSON.stringify(actions)}`)
})

database.on('save_data', async (service, data) => {
    console.log(`### action::save_data from ${service}:`, data)
    return { save_data_ack: { status: 'saved' } }
})

database.start()
