/**
 * System helper of RadioBarrage: applies the splash damage when a rocket lands and removes the rocket.
 */
function RadioBarrageImpact() {}

RadioBarrageImpact.prototype.Schema = "<a:component type='system'/><empty/>";

RadioBarrageImpact.prototype.Init = function()
{
};

RadioBarrageImpact.prototype.SOUND = "attack/impact/he_explosion_medium.xml";

/**
 * @param {Object} data
 * @param {Vector3D} data.position - Where the rocket landed.
 * @param {number} data.projectileId
 * @param {number} data.attacker - Entity id of the radio operator.
 * @param {number} data.attackerOwner
 * @param {number} data.radius - Splash radius.
 * @param {number} data.crush - Crush damage at the centre.
 * @param {string} [data.sound] - Sound group of the explosion (default SOUND).
 */
RadioBarrageImpact.prototype.Impact = function(data)
{
	Engine.QueryInterface(SYSTEM_ENTITY, IID_SoundManager).PlaySoundGroupAtPosition(data.sound || this.SOUND, data.position);

	AttackHelper.CauseDamageOverArea({
		"type": "Barrage",
		"attackData": { "Damage": { "Crush": data.crush } },
		"attacker": data.attacker,
		"attackerOwner": data.attackerOwner,
		"origin": Vector2D.from3D(data.position),
		"radius": data.radius,
		"shape": "Circular",
		"friendlyFire": false
	});

	Engine.QueryInterface(SYSTEM_ENTITY, IID_ProjectileManager).RemoveProjectile(data.projectileId);
};

/**
 * One burst of a strafing run (AirstrikePlane.js): small splash of Pierce (and a little Crush), much stronger
 * against infantry than against anything else.
 * @param {Object} data - { position, projectileId, attacker, attackerOwner, radius, pierce, crush, infantryMultiplier, sound }
 */
RadioBarrageImpact.prototype.Strafe = function(data)
{
	if (data.sound)
		Engine.QueryInterface(SYSTEM_ENTITY, IID_SoundManager).PlaySoundGroupAtPosition(data.sound, data.position);

	AttackHelper.CauseDamageOverArea({
		"type": "Strafe",
		"attackData": {
			"Damage": { "Pierce": data.pierce, "Crush": data.crush },
			"Bonuses": { "Infantry": { "Classes": "Infantry", "Multiplier": data.infantryMultiplier } }
		},
		"attacker": data.attacker,
		"attackerOwner": data.attackerOwner,
		"origin": Vector2D.from3D(data.position),
		"radius": data.radius,
		"shape": "Circular",
		"friendlyFire": false
	});

	Engine.QueryInterface(SYSTEM_ENTITY, IID_ProjectileManager).RemoveProjectile(data.projectileId);
};

/**
 * Launch time of a naval fire-support strike (see NavalStrike.js), run here so a ship sunk during the countdown is
 * noticed: the strike is called off (the marker goes with it) instead of silently never coming.
 * @param {Object} data - { ship, owner, x, z, marker }
 */
RadioBarrageImpact.prototype.NavalLaunch = function(data)
{
	const cmpNavalStrike = Engine.QueryInterface(data.ship, IID_NavalStrike);
	if (cmpNavalStrike && cmpNavalStrike.IsDeployed())
	{
		cmpNavalStrike.LaunchSalvo(data);
		return;
	}

	if (Engine.QueryInterface(data.marker, IID_Position))
		Engine.DestroyEntity(data.marker);
	Engine.QueryInterface(SYSTEM_ENTITY, IID_GuiInterface).PushNotification({
		"type": "text",
		"players": [data.owner],
		"message": markForTranslation("Naval strike called off: the fire-support ship was lost."),
		"translateMessage": true
	});
};

/**
 * Timed removal of short-lived effect entities (markers, muzzle flashes): the Decay component cannot be used on
 * synchronised entities, so whoever spawns an effect schedules this instead.
 */
RadioBarrageImpact.prototype.RemoveEntity = function(ent)
{
	// The entity may already be gone (a called-off naval strike removes its marker early)
	if (Engine.QueryInterface(SYSTEM_ENTITY, IID_TemplateManager).GetCurrentTemplateName(ent))
		Engine.DestroyEntity(ent);
};

Engine.RegisterSystemComponentType(IID_RadioBarrageImpact, "RadioBarrageImpact", RadioBarrageImpact);
