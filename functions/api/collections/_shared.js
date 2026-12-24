export const COLLECTIONS = {
  linkups: { ownerField: 'userId' },
  talk_posts: { ownerField: 'userId' },
  talk_replies: { ownerField: 'userId' },
  lifestyle_posts: { ownerField: 'authorId' },
  social_pages: { ownerField: 'ownerId' },
  travel_rides: { ownerField: 'driverId' },
  travel_requests: { ownerField: 'userId' },
  travel_request_access: { ownerField: 'userId', mineOnly: true },
  online_alert_access: { ownerField: 'userId', mineOnly: true },
  ride_bookings: { ownerField: 'passengerId', driverField: 'driverId' },
  travel_reviews: { ownerField: 'reviewerId' },
  passenger_ratings: { ownerField: 'driverId' },
  travel_route_alerts: { ownerField: 'userId', mineOnly: true },
  event_tickets: { ownerField: 'holderId', mineOnly: true },
  service_reviews: { ownerField: 'reviewerId' },
  ads: { ownerField: 'createdBy' },
  savings_vaults: { ownerField: 'userId', mineOnly: true },
  joint_savings_vaults: { ownerField: 'creatorId' },
  scheduled_allowances: { ownerField: 'gifterId' },
  roommate_listings: { ownerField: 'ownerId' }
};

export const ITEM_ID_PATTERN = /^[A-Za-z0-9_-]{1,160}$/;
