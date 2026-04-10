import { waitForEvenAppBridge } from '@evenrealities/even_hub_sdk'

async function init() {
  const bridge = await waitForEvenAppBridge()
  console.log('Bridge ready, trying raw call...')

  const result = await bridge.callEvenApp('createStartUpPageContainer', {
    containerTotalNum: 1,
    textObject: [{
      xPosition: 0,
      yPosition: 0,
      width: 576,
      height: 288,
      borderWidth: 0,
      borderColor: 5,
      paddingLength: 4,
      containerID: 1,
      containerName: 'main',
      content: 'Hello G2!',
      isEventCapture: 1,
    }]
  })

  console.log('Raw result: ' + JSON.stringify(result))
}

init().catch(e => console.log('ERROR: ' + e.message))
