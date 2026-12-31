import type SettingsRepository from '../../db/repository/Settings'
import { DEFAULT_TIME_ZONE } from '../../db/repository/Settings'

export interface ShopSettings {
  shopClosed: boolean
  shopClosedReason: string
  // an ISO UTC time, empty for none
  shopReopensAt: string
  shopOpeningHours: string
  // an ISO UTC time, empty for none
  shopOpenNotifiedAt: string
  timeZone: string
}

// Read fresh on every call, as a cached copy would let an order through after the counter closed the shop
const readShopSettings = async (
  settings: Pick<SettingsRepository, 'findAll'>,
): Promise<ShopSettings> => {
  const values = new Map(
    (await settings.findAll()).map((row) => [row.name, row.value]),
  )
  return {
    shopClosed: values.get('shopClosed') === 'true',
    shopClosedReason: values.get('shopClosedReason') ?? '',
    shopReopensAt: values.get('shopReopensAt') ?? '',
    shopOpeningHours: values.get('shopOpeningHours') ?? '',
    shopOpenNotifiedAt: values.get('shopOpenNotifiedAt') ?? '',
    timeZone: values.get('timeZone') ?? DEFAULT_TIME_ZONE,
  }
}

export default readShopSettings
