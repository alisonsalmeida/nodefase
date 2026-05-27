const { MicroService } = require('../../')

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

const sensor = new MicroService('tcp://localhost:3000', 'tcp://localhost:4000', 'EnergySensor')

sensor.on('on_connect', () => {
    console.log('### on_connect ###')
})

sensor.on('on_new_service', (service, actions) => {
    console.log(`### on_new_service ### service: ${service} - actions: ${JSON.stringify(actions)}`)
})

sensor.task(async () => {
    while (true) {
        const sensorData = Math.floor(Math.random() * 40) + 10
        const result = await sensor.request_action('save_data', { sensor: sensorData })
        console.log(`save_data result:`, result)
        await sleep(2000)
    }
})

sensor.start()
