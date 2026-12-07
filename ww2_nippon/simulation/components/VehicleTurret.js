/**
 * Attaches an independently rotating turret sub-entity to a vehicle hull using CCmpPosition::SetTurretParent.
 * Handles turret lifecycle, smooth TurnRate-tracked yaw aiming toward targets without spinning the chassis,
 * barrel launch-point lookup, and recoil animation playback.
 */
function VehicleTurret() {}

VehicleTurret.prototype.Schema =
	"<a:help>Attaches a rotating turret entity to this vehicle.</a:help>" +
	"<element name='Template' a:help='Entity template name for the turret actor'>" +
		"<text/>" +
	"</element>" +
	"<element name='Offset' a:help='Turret mount offset in simulation coordinates relative to hull'>" +
		"<attribute name='x'><data type='decimal'/></attribute>" +
		"<attribute name='y'><data type='decimal'/></attribute>" +
		"<attribute name='z'><data type='decimal'/></attribute>" +
	"</element>" +
	"<optional>" +
		"<element name='AimTolerance' a:help='Maximum yaw error in radians allowed before firing'>" +
			"<data type='decimal'/>" +
		"</element>" +
	"</optional>";

function NormalizeAngleDiff(diff)
{
	diff = (diff + Math.PI) % (2 * Math.PI);
	if (diff < 0)
		diff += 2 * Math.PI;
	return diff - Math.PI;
}

VehicleTurret.prototype.Init = function()
{
	this.turretEntity = INVALID_ENTITY;
	this.aimTolerance = this.template.AimTolerance ? +this.template.AimTolerance : 0.22;
	this.currentYaw = null;
	this.lastYawTime = 0;
};

VehicleTurret.prototype.OnOwnershipChanged = function(msg)
{
	if (msg.to == INVALID_PLAYER)
	{
		this.DestroyTurret();
		return;
	}
	if (this.turretEntity == INVALID_ENTITY)
	{
		this.SpawnTurret(msg.to);
		return;
	}
	const cmpTurretOwner = Engine.QueryInterface(this.turretEntity, IID_Ownership);
	if (cmpTurretOwner)
		cmpTurretOwner.SetOwner(msg.to);
};

VehicleTurret.prototype.OnDestroy = function()
{
	this.DestroyTurret();
};

VehicleTurret.prototype.SpawnTurret = function(owner)
{
	const turret = Engine.AddEntity(this.template.Template);
	if (turret == INVALID_ENTITY)
		return;

	this.turretEntity = turret;
	this.currentYaw = null;
	this.lastYawTime = 0;

	const cmpTurretOwner = Engine.QueryInterface(turret, IID_Ownership);
	if (cmpTurretOwner)
		cmpTurretOwner.SetOwner(owner);

	const cmpTurretPos = Engine.QueryInterface(turret, IID_Position);
	const cmpHullPos = Engine.QueryInterface(this.entity, IID_Position);
	if (cmpTurretPos && cmpHullPos)
	{
		const offset = new Vector3D(
			+this.template.Offset["@x"],
			+this.template.Offset["@y"],
			+this.template.Offset["@z"]
		);
		cmpTurretPos.SetTurretParent(this.entity, offset);
		cmpTurretPos.SetYRotation(cmpHullPos.GetRotation().y);
	}
};

VehicleTurret.prototype.DestroyTurret = function()
{
	if (this.turretEntity == INVALID_ENTITY)
		return;
	const ent = this.turretEntity;
	this.turretEntity = INVALID_ENTITY;
	Engine.DestroyEntity(ent);
};

VehicleTurret.prototype.GetTurretEntity = function()
{
	return this.turretEntity;
};

VehicleTurret.prototype.StepYawTowards = function(desiredYaw)
{
	const cmpTurretPos = Engine.QueryInterface(this.turretEntity, IID_Position);
	const cmpHullPos = Engine.QueryInterface(this.entity, IID_Position);
	if (!cmpTurretPos || !cmpHullPos || !cmpTurretPos.IsInWorld())
		return;

	const now = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).GetTime();
	if (this.currentYaw === null)
	{
		this.currentYaw = cmpHullPos.GetRotation().y;
		this.lastYawTime = now;
	}
	const dt = Math.max(0, (now - this.lastYawTime) / 1000);
	this.lastYawTime = now;

	const turnRate = cmpTurretPos.GetTurnRate() || 2.4;
	const maxStep = turnRate * dt;
	const diff = NormalizeAngleDiff(desiredYaw - this.currentYaw);
	if (Math.abs(diff) <= maxStep)
		this.currentYaw = desiredYaw;
	else
		this.currentYaw += Math.sign(diff) * maxStep;

	cmpTurretPos.TurnTo(desiredYaw);
};

VehicleTurret.prototype.AimAt = function(target)
{
	if (this.turretEntity == INVALID_ENTITY)
		return;
	const cmpTurretPos = Engine.QueryInterface(this.turretEntity, IID_Position);
	const cmpTargetPos = Engine.QueryInterface(target, IID_Position);
	if (!cmpTurretPos || !cmpTurretPos.IsInWorld() || !cmpTargetPos || !cmpTargetPos.IsInWorld())
		return;
	const angle = cmpTurretPos.GetPosition2D().angleTo(cmpTargetPos.GetPosition2D());
	this.StepYawTowards(angle);
};

VehicleTurret.prototype.ResetHeading = function()
{
	if (this.turretEntity == INVALID_ENTITY)
		return;
	const cmpTurretPos = Engine.QueryInterface(this.turretEntity, IID_Position);
	const cmpHullPos = Engine.QueryInterface(this.entity, IID_Position);
	if (!cmpTurretPos || !cmpTurretPos.IsInWorld() || !cmpHullPos || !cmpHullPos.IsInWorld())
		return;
	this.StepYawTowards(cmpHullPos.GetRotation().y);
};

VehicleTurret.prototype.IsAligned = function(target)
{
	if (this.turretEntity == INVALID_ENTITY)
		return true;
	const cmpTurretPos = Engine.QueryInterface(this.turretEntity, IID_Position);
	const cmpTargetPos = Engine.QueryInterface(target, IID_Position);
	const cmpHullPos = Engine.QueryInterface(this.entity, IID_Position);
	if (!cmpTurretPos || !cmpTurretPos.IsInWorld() || !cmpTargetPos || !cmpTargetPos.IsInWorld())
		return true;
	if (this.currentYaw === null)
		this.currentYaw = cmpHullPos ? cmpHullPos.GetRotation().y : cmpTurretPos.GetRotation().y;
	const desired = cmpTurretPos.GetPosition2D().angleTo(cmpTargetPos.GetPosition2D());
	return Math.abs(NormalizeAngleDiff(desired - this.currentYaw)) <= this.aimTolerance;
};

VehicleTurret.prototype.GetLaunchPoint = function()
{
	if (this.turretEntity == INVALID_ENTITY)
		return null;
	const cmpVisual = Engine.QueryInterface(this.turretEntity, IID_Visual);
	if (cmpVisual)
	{
		const pt = cmpVisual.GetProjectileLaunchPoint();
		if (pt && pt.length() > 0)
			return pt;
	}
	const cmpTurretPos = Engine.QueryInterface(this.turretEntity, IID_Position);
	return cmpTurretPos && cmpTurretPos.IsInWorld() ? cmpTurretPos.GetPosition() : null;
};

VehicleTurret.prototype.PlayFireAnimation = function(repeatTime)
{
	if (this.turretEntity == INVALID_ENTITY)
		return;
	const cmpVisual = Engine.QueryInterface(this.turretEntity, IID_Visual);
	if (!cmpVisual)
		return;
	cmpVisual.SelectAnimation("attack_ranged", true, 1.0, "");
	if (repeatTime)
	{
		cmpVisual.SetAnimationSyncRepeat(repeatTime);
		cmpVisual.SetAnimationSyncOffset(repeatTime);
	}
};

// Rotate only the turret when aiming at a target, leaving the vehicle chassis heading undisturbed
{
	const faceTowardsTarget = UnitAI.prototype.FaceTowardsTarget;
	UnitAI.prototype.FaceTowardsTarget = function(target)
	{
		const cmpVehicleTurret = Engine.QueryInterface(this.entity, IID_VehicleTurret);
		if (cmpVehicleTurret)
		{
			cmpVehicleTurret.AimAt(target);
			return;
		}
		faceTowardsTarget.apply(this, arguments);
	};
}

// Guard stationary and moving shots so MuzzleFlash, BurstFire, and AttackTurret wait until the turret aligns
{
	const performAttack = Attack.prototype.PerformAttack;
	Attack.prototype.PerformAttack = function(type, target)
	{
		const cmpVehicleTurret = Engine.QueryInterface(this.entity, IID_VehicleTurret);
		if (cmpVehicleTurret)
		{
			cmpVehicleTurret.AimAt(target);
			if (!cmpVehicleTurret.IsAligned(target))
				return;
		}
		return performAttack.apply(this, arguments);
	};
}

Engine.RegisterComponentType(IID_VehicleTurret, "VehicleTurret", VehicleTurret);
