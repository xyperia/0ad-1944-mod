/**
 * Radio Operator fire mission: the player picks a point inside the operator's vision range, a marker shows the
 * target, and after `Delay` ms a rocket barrage rains on a circle of `Radius` around it for `Duration` ms.
 * The operator has to stay alive until the barrage ends (a dead radio cannot direct fire).
 */
function RadioBarrage() {}

RadioBarrage.prototype.Schema =
	"<element name='Cost' a:help='Resources spent per fire mission'><interleave>" +
		"<element name='food'><data type='nonNegativeInteger'/></element>" +
		"<element name='wood'><data type='nonNegativeInteger'/></element>" +
		"<element name='stone'><data type='nonNegativeInteger'/></element>" +
		"<element name='metal'><data type='nonNegativeInteger'/></element>" +
	"</interleave></element>" +
	"<element name='Cooldown' a:help='Time in milliseconds before another fire mission can be called'><data type='nonNegativeInteger'/></element>" +
	"<element name='Delay' a:help='Time in milliseconds between calling the barrage and the first rocket landing'><data type='nonNegativeInteger'/></element>" +
	"<element name='Duration' a:help='Time in milliseconds the rockets keep falling'><data type='positiveInteger'/></element>" +
	"<element name='Interval' a:help='Time in milliseconds between two rockets'><data type='positiveInteger'/></element>" +
	"<element name='Radius' a:help='Radius of the circle the rockets fall in'><ref name='nonNegativeDecimal'/></element>" +
	"<element name='BlastRadius' a:help='Splash radius of a single rocket'><ref name='nonNegativeDecimal'/></element>" +
	"<element name='Crush' a:help='Crush damage of a single rocket at its centre'><ref name='nonNegativeDecimal'/></element>" +
	"<optional><element name='StrikeShip' a:help='Template of the naval fire-support ship (NavalStrike) this operator can call; its numbers fill the button tooltip'><text/></element></optional>";

/** Height the rockets start falling from and their horizontal approach distance and speed. */
RadioBarrage.prototype.DROP_HEIGHT = 130;
RadioBarrage.prototype.DROP_OFFSET = 25;
RadioBarrage.prototype.DROP_SPEED = 30;
RadioBarrage.prototype.GRAVITY = 98;
RadioBarrage.prototype.IMPACT_SOUND = "attack/impact/he_explosion_medium.xml";

RadioBarrage.prototype.Init = function()
{
	this.readyTime = 0;
	RegisterRadioBarrageCommand();
};

RadioBarrage.prototype.OnDeserialized = function()
{
	RegisterRadioBarrageCommand();
};

/** Numbers for the GUI button tooltip, and the template of the fire-support ship the operator can radio. */
RadioBarrage.prototype.GetInfo = function()
{
	const cost = {};
	for (const type in this.template.Cost)
		if (+this.template.Cost[type])
			cost[type] = +this.template.Cost[type];
	return {
		"cost": cost,
		"cooldown": +this.template.Cooldown,
		"delay": +this.template.Delay,
		"duration": +this.template.Duration,
		"strikeShip": this.template.StrikeShip || ""
	};
};

RadioBarrage.prototype.GetRemainingCooldown = function()
{
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	return Math.max(0, this.readyTime - cmpTimer.GetTime());
};

RadioBarrage.prototype.Notify = function(message)
{
	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	const cmpGuiInterface = Engine.QueryInterface(SYSTEM_ENTITY, IID_GuiInterface);
	if (!cmpOwnership || !cmpGuiInterface)
		return;

	cmpGuiInterface.PushNotification({
		"type": "text",
		"players": [cmpOwnership.GetOwner()],
		"message": message,
		"translateMessage": true
	});
};

/**
 * Calls a barrage on (x, z).
 * @return {boolean} Whether the fire mission was accepted.
 */
RadioBarrage.prototype.Fire = function(x, z)
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	if (!cmpPosition || !cmpPosition.IsInWorld())
		return false;

	if (this.GetRemainingCooldown() > 0)
	{
		this.Notify(markForTranslation("The radio operator is still reloading the fire mission."));
		return false;
	}

	const cmpVision = Engine.QueryInterface(this.entity, IID_Vision);
	const pos = cmpPosition.GetPosition2D();
	const range = cmpVision ? cmpVision.GetRange() : 0;
	if (Math.sqrt((x - pos.x) * (x - pos.x) + (z - pos.y) * (z - pos.y)) > range)
	{
		this.Notify(markForTranslation("The target is outside the radio operator's line of sight."));
		return false;
	}

	// The player is charged (and told when they cannot afford it) only once the mission is otherwise valid
	const cmpPlayer = QueryOwnerInterface(this.entity, IID_Player);
	const cost = {};
	for (const type in this.template.Cost)
		if (+this.template.Cost[type])
			cost[type] = +this.template.Cost[type];
	if (!cmpPlayer || !cmpPlayer.TrySubtractResources(cost))
		return false;

	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	this.readyTime = cmpTimer.GetTime() + +this.template.Cooldown;

	// Target marker for the whole delay and the barrage itself
	const marker = Engine.AddEntity("special/radio_barrage_marker");
	const cmpMarkerPosition = Engine.QueryInterface(marker, IID_Position);
	if (cmpMarkerPosition)
		cmpMarkerPosition.JumpTo(x, z);
	const cmpMarkerOwnership = Engine.QueryInterface(marker, IID_Ownership);
	if (cmpMarkerOwnership && cmpOwnership)
		cmpMarkerOwnership.SetOwner(cmpOwnership.GetOwner());

	cmpTimer.SetTimeout(SYSTEM_ENTITY, IID_RadioBarrageImpact, "RemoveEntity", +this.template.Delay + +this.template.Duration + 1500, marker);
	cmpTimer.SetTimeout(this.entity, IID_RadioBarrage, "StartBarrage", +this.template.Delay, { "x": x, "z": z });
	this.Notify(markForTranslation("Fire mission called. Rockets incoming in 10 seconds!"));
	return true;
};

RadioBarrage.prototype.StartBarrage = function(data)
{
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	const interval = +this.template.Interval;
	this.dropTimer = cmpTimer.SetInterval(this.entity, IID_RadioBarrage, "DropRocket", 0, interval, data);
	cmpTimer.SetTimeout(this.entity, IID_RadioBarrage, "EndBarrage", +this.template.Duration, null);
};

RadioBarrage.prototype.EndBarrage = function()
{
	if (this.dropTimer)
		Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).CancelTimer(this.dropTimer);
	this.dropTimer = undefined;
};

/** Launches one rocket onto a random point of the barrage circle. */
RadioBarrage.prototype.DropRocket = function(data)
{
	const cmpTerrain = Engine.QueryInterface(SYSTEM_ENTITY, IID_Terrain);
	const cmpProjectileManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_ProjectileManager);
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);

	const angle = randFloat(0, 2 * Math.PI);
	const distance = +this.template.Radius * Math.sqrt(randFloat(0, 1));
	const x = data.x + distance * Math.cos(angle);
	const z = data.z + distance * Math.sin(angle);
	const ground = cmpTerrain.GetGroundLevel(x, z);

	const approach = randFloat(0, 2 * Math.PI);
	const target = new Vector3D(x, ground, z);
	const launch = new Vector3D(x + this.DROP_OFFSET * Math.cos(approach), ground + this.DROP_HEIGHT, z + this.DROP_OFFSET * Math.sin(approach));
	const projectileId = cmpProjectileManager.LaunchProjectileAtPoint(launch, target, this.DROP_SPEED, this.GRAVITY,
		"projectiles/howitzer_shell.xml", "props/special/he_explosion.xml", 1.0);

	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	// Lands on the system entity so the rocket still explodes if the operator dies while it falls
	cmpTimer.SetTimeout(SYSTEM_ENTITY, IID_RadioBarrageImpact, "Impact", this.DROP_OFFSET / this.DROP_SPEED * 1000, {
		"position": target,
		"projectileId": projectileId,
		"attacker": this.entity,
		"attackerOwner": cmpOwnership ? cmpOwnership.GetOwner() : INVALID_PLAYER,
		"radius": +this.template.BlastRadius,
		"crush": +this.template.Crush
	});
};

/**
 * The "radio-barrage" player command: { "entities": [...], "x": ..., "z": ... }.
 * g_Commands lives in public's Commands.js; register on every load order (script load and component init).
 */
function RegisterRadioBarrageCommand()
{
	if (typeof g_Commands == "undefined" || g_Commands["radio-barrage"])
		return;

	g_Commands["radio-barrage"] = function(player, cmd, data)
	{
		for (const ent of data.entities || [])
		{
			const cmpRadioBarrage = Engine.QueryInterface(ent, IID_RadioBarrage);
			if (cmpRadioBarrage && cmpRadioBarrage.Fire(cmd.x, cmd.z))
				return;
		}
	};
}

try
{
	RegisterRadioBarrageCommand();
}
catch (e)
{
	// g_Commands is not available yet; Init/OnDeserialized register the command.
}

Engine.RegisterComponentType(IID_RadioBarrage, "RadioBarrage", RadioBarrage);
