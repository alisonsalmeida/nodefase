const { MicroService } = require('../../')

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

const sensor = new MicroService('tcp://localhost:3000', 'tcp://localhost:4000', 'EnergySensor')

sensor.on('on_connect', () => {
    console.log('### on_connect ###')
})

// fire-and-forget: sends but does not await the result
sensor.task(async () => {
    console.log('send message and not wait response')
    while (true) {
        const data = Math.floor(Math.random() * 40) + 10
        sensor.request_action('save_data', { sensor: data })
        await sleep(2000)
    }
})

// await the result normally
sensor.task(async () => {
    console.log('send message and wait for response')
    while (true) {
        const data = Math.floor(Math.random() * 40) + 10
        const result = await sensor.request_action('save_data', { sensor: data }, 10)
        console.log('save_data result:', result)
        await sleep(2000)
    }
})

// capture a remote exception
sensor.task(async () => {
    console.log('send message and capture remote exception')
    while (true) {
        try {
            await sensor.request_action('error_save_data', { sensor: 1 })
        } catch (e) {
            console.error(`remote error (${e.name}): ${e.message}`)
        } finally {
            await sleep(2000)
        }
    }
})

// capture a timeout from a slow remote action
sensor.task(async () => {
    console.log('send message and capture timeout')
    while (true) {
        try {
            await sensor.request_action('timeout_save_data', { sensor: 1 }, 3)
        } catch (e) {
            console.error(`timeout error (${e.name}): ${e.message}`)
        } finally {
            await sleep(2000)
        }
    }
})

sensor.start()
