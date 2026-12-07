/**
 * Naval fire-support strike (missiles or a heavy shell salvo, depending on the ship). The ship never fires on its own: a Radio Operator (class Spotter)
 * picks a point inside its line of sight and sends the "naval-strike" command; the owner's nearest ready fire-support ship
 * takes the mission, the player pays `Cost`, and after `Delay` ms the ship launches `Missiles` missiles,
 * `Interval` ms apart, onto a circle of `Radius` around the point. Each one deals `Crush` damage (falling off
 * over `BlastRadius`). Every such ship then reloads for `Cooldown` ms on its own. If the ship is sunk before it
 * launches, the strike is called off.
 */
function NavalStrike() {}

NavalStrike.prototype.Schema =
	"<element name='Cost' a:help='Resources spent per strike'><interleave>" +
		"<element name='food'><data type='nonNegativeInteger'/></element>" +
		"<element name='wood'><data type='nonNegativeInteger'/></element>" +
		"<element name='stone'><data type='nonNegativeInteger'/></element>" +
		"<element name='metal'><data type='nonNegativeInteger'/></element>" +
	"</interleave></element>" +
	"<element name='Cooldown' a:help='Time in milliseconds before this ship can launch again'><data type='nonNegativeInteger'/></element>" +
	"<element name='Delay' a:help='Time in milliseconds between the radio call and the launch'><data type='nonNegativeInteger'/></element>" +
	"<element name='Missiles' a:help='Missiles per strike'><data type='positiveInteger'/></element>" +
	"<element name='Interval' a:help='Time in milliseconds between two launches'><data type='nonNegativeInteger'/></element>" +
	"<element name='Radius' a:help='Radius of the circle the missiles land in'><ref name='nonNegativeDecimal'/></element>" +
	"<element name='BlastRadius' a:help='Splash radius of a single missile'><ref name='nonNegativeDecimal'/></element>" +
	"<element name='Crush' a:help='Crush damage of a single missile at its centre'><ref name='nonNegativeDecimal'/></element>";

NavalStrike.prototype.MISSILE_ACTOR = "projectiles/naval_missile.xml";
NavalStrike.prototype.IMPACT_ACTOR = "props/special/naval_explosion.xml";
NavalStrike.prototype.LAUNCH_SOUND = "attack/weapon/naval_missile_launch.xml";
NavalStrike.prototype.IMPACT_SOUND = "attack/impact/he_explosion_large.xml";
/** Missiles reach any point within about this many seconds, but never fly slower than MIN_SPEED. */
NavalStrike.prototype.FLIGHT_TIME = 3;
NavalStrike.prototype.MIN_SPEED = 90;
NavalStrike.prototype.GRAVITY = 40;

NavalStrike.prototype.Init = function()
{
	this.readyTime = 0;
	RegisterNavalStrikeCommand();
};

NavalStrike.prototype.OnDeserialized = function()
{
	RegisterNavalStrikeCommand();
};

NavalStrike.prototype.GetRemainingCooldown = function()
{
	return Math.max(0, this.readyTime - Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).GetTime());
};

NavalStrike.prototype.IsDeployed = function()
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	return !!cmpPosition && cmpPosition.IsInWorld();
};

NavalStrike.prototype.GetCost = function()
{
	const cost = {};
	for (const type in this.template.Cost)
		if (+this.template.Cost[type])
			cost[type] = +this.template.Cost[type];
	return cost;
};

/** Takes the mission: starts the reload and schedules the launch (on the system entity, so a sunk ship is noticed). */
NavalStrike.prototype.Order = function(x, z, owner)
{
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	this.readyTime = cmpTimer.GetTime() + +this.template.Cooldown;

	const delay = +this.template.Delay;
	const salvo = (+this.template.Missiles - 1) * +this.template.Interval;
	const marker = Engine.AddEntity("special/radio_barrage_marker");
	const cmpMarkerPosition = Engine.QueryInterface(marker, IID_Position);
	if (cmpMarkerPosition)
		cmpMarkerPosition.JumpTo(x, z);
	const cmpMarkerOwnership = Engine.QueryInterface(marker, IID_Ownership);
	if (cmpMarkerOwnership)
		cmpMarkerOwnership.SetOwner(owner);
	cmpTimer.SetTimeout(SYSTEM_ENTITY, IID_RadioBarrageImpact, "RemoveEntity", delay + salvo + this.FLIGHT_TIME * 1000 + 1500, marker);

	this.pending = {
		"owner": owner,
		"marker": marker,
		"timer": cmpTimer.SetTimeout(SYSTEM_ENTITY, IID_RadioBarrageImpact, "NavalLaunch", delay, {
			"ship": this.entity,
			"owner": owner,
			"x": x,
			"z": z,
			"marker": marker
		})
	};
};

/** A ship sunk (or lost to another player) during the countdown calls its strike off right away. */
NavalStrike.prototype.OnOwnershipChanged = function(msg)
{
	if (!this.pending || msg.from == INVALID_PLAYER)
		return;

	const pending = this.pending;
	delete this.pending;
	Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).CancelTimer(pending.timer);
	Engine.QueryInterface(SYSTEM_ENTITY, IID_RadioBarrageImpact).RemoveEntity(pending.marker);
	NotifyNavalStrike(pending.owner, markForTranslation("Naval strike called off: the fire-support ship was lost."));
};

/** Called by RadioBarrageImpact.NavalLaunch once the delay is over and the ship is still afloat. */
NavalStrike.prototype.LaunchSalvo = function(data)
{
	delete this.pending;
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	for (let i = 0; i < +this.template.Missiles; ++i)
		cmpTimer.SetTimeout(this.entity, IID_NavalStrike, "FireMissile", i * +this.template.Interval, data);
};

NavalStrike.prototype.FireMissile = function(data)
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	if (!cmpPosition || !cmpPosition.IsInWorld())
		return;

	const cmpTerrain = Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain);
	const cmpProjectileManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_ProjectileManager);
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);

	const angle = randFloat(0, 2 * Math.PI);
	const distance = +this.template.Radius * Math.sqrt(randFloat(0, 1));
	const x = data.x + distance * Math.cos(angle);
	const z = data.z + distance * Math.sin(angle);
	const target = new Vector3D(x, cmpTerrain.GetGroundLevel(x, z), z);

	let launch = Engine.QueryInterface(this.entity, IID_Visual)?.GetProjectileLaunchPoint();
	if (!launch || launch.length() == 0)
	{
		const pos = cmpPosition.GetPosition();
		launch = new Vector3D(pos.x, pos.y + 6, pos.z);
	}

	const horizontal = Math.max(1, launch.horizDistanceTo(target));
	const speed = Math.max(this.MIN_SPEED, horizontal / this.FLIGHT_TIME);
	const projectileId = cmpProjectileManager.LaunchProjectileAtPoint(launch, target, speed, this.GRAVITY,
		this.MISSILE_ACTOR, this.IMPACT_ACTOR, 2.0);
	Engine.QueryInterface(SYSTEM_ENTITY, IID_SoundManager).PlaySoundGroupAtPosition(this.LAUNCH_SOUND, launch);

	cmpTimer.SetTimeout(SYSTEM_ENTITY, IID_RadioBarrageImpact, "Impact", horizontal / speed * 1000, {
		"position": target,
		"projectileId": projectileId,
		"attacker": this.entity,
		"attackerOwner": data.owner,
		"radius": +this.template.BlastRadius,
		"crush": +this.template.Crush,
		"sound": this.IMPACT_SOUND
	});
};

Engine.RegisterComponentType(IID_NavalStrike, "NavalStrike", NavalStrike);

/**
 * The owner's fire-support ships, for both the command and the GUI.
 * @return {{deployed: number, ready: number, remaining: number}} - Ships afloat, how many can launch now, and
 *   the shortest remaining reload (ms) when none can.
 */
function GetNavalStrikeStatus(owner)
{
	const status = { "deployed": 0, "ready": 0, "remaining": 0 };
	for (const ship of GetNavalStrikeShips(owner))
	{
		const cmpNavalStrike = Engine.QueryInterface(ship, IID_NavalStrike);
		const remaining = cmpNavalStrike.GetRemainingCooldown();
		++status.deployed;
		if (remaining == 0)
			++status.ready;
		else if (!status.remaining || remaining < status.remaining)
			status.remaining = remaining;
	}
	if (status.ready)
		status.remaining = 0;
	return status;
}

function GetNavalStrikeShips(owner)
{
	const cmpRangeManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_RangeManager);
	return cmpRangeManager.GetEntitiesByPlayer(owner).filter(ent => {
		const cmpNavalStrike = Engine.QueryInterface(ent, IID_NavalStrike);
		return cmpNavalStrike && cmpNavalStrike.IsDeployed();
	});
}

function NotifyNavalStrike(player, message)
{
	Engine.QueryInterface(SYSTEM_ENTITY, IID_GuiInterface).PushNotification({
		"type": "text",
		"players": [player],
		"message": message,
		"translateMessage": true
	});
}

/**
 * Radio Operator calls a strike on (x, z).
 * @return {boolean} Whether a ship took the mission.
 */
function CallNavalStrike(spotter, x, z)
{
	const cmpIdentity = Engine.QueryInterface(spotter, IID_Identity);
	const cmpPosition = Engine.QueryInterface(spotter, IID_Position);
	const cmpOwnership = Engine.QueryInterface(spotter, IID_Ownership);
	if (!cmpIdentity || !cmpIdentity.HasClass("Spotter") || !cmpPosition || !cmpPosition.IsInWorld() || !cmpOwnership)
		return false;
	const owner = cmpOwnership.GetOwner();

	const cmpVision = Engine.QueryInterface(spotter, IID_Vision);
	const pos = cmpPosition.GetPosition2D();
	if (Math.sqrt((x - pos.x) * (x - pos.x) + (z - pos.y) * (z - pos.y)) > (cmpVision ? cmpVision.GetRange() : 0))
	{
		NotifyNavalStrike(owner, markForTranslation("The target is outside the radio operator's line of sight."));
		return false;
	}

	const ships = GetNavalStrikeShips(owner);
	if (!ships.length)
	{
		NotifyNavalStrike(owner, markForTranslation("No fire-support ship is deployed."));
		return false;
	}

	// The nearest ready ship takes the mission
	let best;
	let bestDistance = Infinity;
	for (const ship of ships)
	{
		if (Engine.QueryInterface(ship, IID_NavalStrike).GetRemainingCooldown() > 0)
			continue;
		const shipPos = Engine.QueryInterface(ship, IID_Position).GetPosition2D();
		const distance = (shipPos.x - x) * (shipPos.x - x) + (shipPos.y - z) * (shipPos.y - z);
		if (distance < bestDistance)
		{
			best = ship;
			bestDistance = distance;
		}
	}
	if (best === undefined)
	{
		NotifyNavalStrike(owner, markForTranslation("Every fire-support ship is still reloading."));
		return false;
	}

	const cmpNavalStrike = Engine.QueryInterface(best, IID_NavalStrike);
	const cmpPlayer = QueryOwnerInterface(spotter, IID_Player);
	if (!cmpPlayer || !cmpPlayer.TrySubtractResources(cmpNavalStrike.GetCost()))
		return false;

	cmpNavalStrike.Order(x, z, owner);
	NotifyNavalStrike(owner, markForTranslation("Naval strike confirmed. Missiles launching in 10 seconds!"));
	return true;
}

/**
 * The "naval-strike" player command: { "entities": [...], "x": ..., "z": ... }. Registered on script load and on
 * component init, whichever comes after public's Commands.js.
 */
function RegisterNavalStrikeCommand()
{
	if (typeof g_Commands == "undefined" || g_Commands["naval-strike"])
		return;

	g_Commands["naval-strike"] = function(player, cmd, data)
	{
		for (const ent of data.entities || [])
			if (CallNavalStrike(ent, cmd.x, cmd.z))
				return;
	};
}

try
{
	RegisterNavalStrikeCommand();
}
catch (e)
{
	// g_Commands is not available yet; Init/OnDeserialized register the command.
}

// Radio operators' entity state carries the fire-support ship status and their own rocket reload, so the GUI can enable,
// explain and count down both fire support buttons
{
	const getEntityState = GuiInterface.prototype.GetEntityState;
	GuiInterface.prototype.GetEntityState = function(player, ent)
	{
		const ret = getEntityState.apply(this, arguments);
		if (!ret)
			return ret;
		const cmpIdentity = Engine.QueryInterface(ent, IID_Identity);
		const cmpOwnership = Engine.QueryInterface(ent, IID_Ownership);
		if (cmpIdentity && cmpIdentity.HasClass("Spotter") && cmpOwnership)
		{
			ret.navalStrike = GetNavalStrikeStatus(cmpOwnership.GetOwner());
			const cmpRadioBarrage = Engine.QueryInterface(ent, IID_RadioBarrage);
			if (cmpRadioBarrage)
			{
				const info = cmpRadioBarrage.GetInfo();
				ret.radioBarrage = {
					"remaining": cmpRadioBarrage.GetRemainingCooldown(),
					"cost": info.cost,
					"cooldown": info.cooldown,
					"delay": info.delay,
					"duration": info.duration,
					"strikeShip": info.strikeShip
				};
				// Tooltip numbers of the ship the operator radios, known even while no such ship is afloat
				const cmpTemplateManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_TemplateManager);
				const shipTemplate = info.strikeShip && cmpTemplateManager.GetTemplate(info.strikeShip);
				if (shipTemplate && shipTemplate.NavalStrike)
				{
					const cost = {};
					for (const type in shipTemplate.NavalStrike.Cost)
						if (+shipTemplate.NavalStrike.Cost[type])
							cost[type] = +shipTemplate.NavalStrike.Cost[type];
					ret.navalStrike.cost = cost;
					ret.navalStrike.cooldown = +shipTemplate.NavalStrike.Cooldown;
					ret.navalStrike.delay = +shipTemplate.NavalStrike.Delay;
				}
			}
		}
		return ret;
	};
}
