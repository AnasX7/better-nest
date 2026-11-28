import { ServiceUnavailableException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { Database } from '../database/database.js'
import { HealthController } from './health.controller.js'

describe('HealthController', () => {
  const checkReadiness = vi.fn()
  let controller: HealthController

  beforeEach(async () => {
    checkReadiness.mockReset()
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: Database, useValue: { checkReadiness } }],
    }).compile()
    controller = module.get(HealthController)
  })

  it('reports success after checking the database', async () => {
    await expect(controller.readiness()).resolves.toEqual({ status: 'ok' })
    expect(checkReadiness).toHaveBeenCalledOnce()
  })

  it('reports an unavailable database', async () => {
    checkReadiness.mockRejectedValue(new Error('connection refused'))
    await expect(controller.readiness()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    )
  })
})
