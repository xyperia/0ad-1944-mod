/**
 * Spawns short-lived muzzle flash and barrel smoke effect entities strictly when a ranged attack fires
 * (never during reload or aiming). Covers infantry, vehicles/turrets, ships, and defensive structures.
 * Wraps Attack.PerformAttack (public's Attack.js is loaded before this file).
 */
const MUZZLE_FLASH_LIFETIME = 120;
const MUZZLE_SMOKE_LIFETIME = 850;

const MUZZLE_EFFECT_SETS = {
	"rifle": [
		{ template: "special/muzzle_fx_flash_rifle", lifetime: MUZZLE_FLASH_LIFETIME },
		{ template: "special/muzzle_fx_smoke_rifle", lifetime: MUZZLE_SMOKE_LIFETIME }
	],
	"auto": [
		{ template: "special/muzzle_fx_flash_auto", lifetime: MUZZLE_FLASH_LIFETIME },
		{ template: "special/muzzle_fx_smoke_rifle", lifetime: MUZZLE_SMOKE_LIFETIME }
	],
	"cannon": [
		{ template: "special/muzzle_fx_flash_cannon", lifetime: MUZZLE_FLASH_LIFETIME },
		{ template: "special/muzzle_fx_smoke_cannon", lifetime: MUZZLE_SMOKE_LIFETIME }
	],
	"cannon_37mm": [
		{ template: "special/muzzle_fx_flash_cannon_37mm", lifetime: MUZZLE_FLASH_LIFETIME },
		{ template: "special/muzzle_fx_smoke_rifle", lifetime: MUZZLE_SMOKE_LIFETIME }
	],
	"cannon_75mm": [
		{ template: "special/muzzle_fx_flash_cannon_75mm", lifetime: MUZZLE_FLASH_LIFETIME },
		{ template: "special/muzzle_fx_smoke_cannon", lifetime: MUZZLE_SMOKE_LIFETIME }
	],
	"cannon_90mm": [
		{ template: "special/muzzle_fx_flash_cannon_90mm", lifetime: MUZZLE_FLASH_LIFETIME },
		{ template: "special/muzzle_fx_smoke_cannon", lifetime: MUZZLE_SMOKE_LIFETIME }
	],
	"cannon_105mm": [
		{ template: "special/muzzle_fx_flash_cannon_105mm", lifetime: MUZZLE_FLASH_LIFETIME },
		{ template: "special/muzzle_fx_smoke_cannon", lifetime: MUZZLE_SMOKE_LIFETIME }
	],
	"mortar": [
		{ template: "special/muzzle_fx_flash_mortar", lifetime: MUZZLE_FLASH_LIFETIME },
		{ template: "special/muzzle_fx_smoke_mortar", lifetime: MUZZLE_SMOKE_LIFETIME }
	],
	"bazooka": [
		{ template: "special/muzzle_fx_flash_bazooka", lifetime: MUZZLE_FLASH_LIFETIME },
		{ template: "special/muzzle_fx_smoke_bazooka", lifetime: MUZZLE_SMOKE_LIFETIME }
	],
	"flame": [
		{ template: "special/muzzle_fx_flash_flame", lifetime: 220 }
	]
};

/**
 * A template picks its effect set through a hidden Identity class "Muzzle_<kind>" (kind = key of
 * MUZZLE_EFFECT_SETS); the class "MuzzleSoundOnSpawn" plays the attack sound together with the effects (vehicles
 * and ships, whose animation has no sound event). Both are emitted by the mod generators from the roster, so the
 * same file serves every WWII civ.
 */
const MUZZLE_CLASS_PREFIX = "Muzzle_";
const MUZZLE_SOUND_CLASS = "MuzzleSoundOnSpawn";
const muzzleInfoCache = new Map();

function GetMuzzleInfo(ent)
{
	const cmpTemplateManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_TemplateManager);
	const name = cmpTemplateManager.GetCurrentTemplateName(ent) || "";
	let info = muzzleInfoCache.get(name);
	if (info !== undefined)
		return info;
	info = null;
	const cmpIdentity = Engine.QueryInterface(ent, IID_Identity);
	if (cmpIdentity)
		for (const cls of cmpIdentity.GetClassesList())
			if (cls.startsWith(MUZZLE_CLASS_PREFIX) && MUZZLE_EFFECT_SETS[cls.slice(MUZZLE_CLASS_PREFIX.length)])
			{
				info = {
					"kind": cls.slice(MUZZLE_CLASS_PREFIX.length),
					"soundOnSpawn": cmpIdentity.HasClass(MUZZLE_SOUND_CLASS)
				};
				break;
			}
	muzzleInfoCache.set(name, info);
	return info;
}

function GetMuzzleLaunchPoint(ent)
{
	const cmpVehicleTurret = typeof IID_VehicleTurret != "undefined" && Engine.QueryInterface(ent, IID_VehicleTurret);
	if (cmpVehicleTurret)
	{
		const pt = cmpVehicleTurret.GetLaunchPoint();
		if (pt && pt.length() > 0)
			return pt;
	}
	const cmpVisual = Engine.QueryInterface(ent, IID_Visual);
	if (cmpVisual)
	{
		const pt = cmpVisual.GetProjectileLaunchPoint();
		if (pt && pt.length() > 0)
			return pt;
	}
	const cmpPosition = Engine.QueryInterface(ent, IID_Position);
	if (!cmpPosition || !cmpPosition.IsInWorld())
		return null;
	const pos = cmpPosition.GetPosition();
	return new Vector3D(pos.x, pos.y + 2.5, pos.z);
}

function SpawnMuzzleEffects(ent)
{
	let shooter = ent;
	const cmpOccWep = typeof IID_OccupiedWeapon != "undefined" && Engine.QueryInterface(ent, IID_OccupiedWeapon);
	if (cmpOccWep)
	{
		const occ = cmpOccWep.GetOccupant();
		if (occ == INVALID_ENTITY)
			return null;
		shooter = occ;
	}
	// The structure's own class is the fallback when the occupant has none
	const info = GetMuzzleInfo(shooter) || (shooter != ent && GetMuzzleInfo(ent));
	if (!info)
		return null;
	const kind = info.kind;

	const point = GetMuzzleLaunchPoint(ent);
	if (!point)
		return null;

	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	const cmpOwnership = Engine.QueryInterface(ent, IID_Ownership);
	for (const fxSpec of MUZZLE_EFFECT_SETS[kind])
	{
		const fx = Engine.AddEntity(fxSpec.template);
		if (fx == INVALID_ENTITY)
			continue;
		cmpTimer.SetTimeout(SYSTEM_ENTITY, IID_RadioBarrageImpact, "RemoveEntity", fxSpec.lifetime, fx);
		const cmpFxPosition = Engine.QueryInterface(fx, IID_Position);
		if (!cmpFxPosition)
			continue;
		cmpFxPosition.JumpTo(point.x, point.z);
		cmpFxPosition.SetHeightFixed(point.y);
		// Reset m_LastYDifference by re-entering the world so particles spawn at point.y instead of sliding from ground up
		cmpFxPosition.MoveOutOfWorld();
		cmpFxPosition.MoveTo(point.x, point.z);
		const cmpTurret = typeof IID_VehicleTurret != "undefined" && Engine.QueryInterface(ent, IID_VehicleTurret);
		const cmpTurretPos = cmpTurret && cmpTurret.GetTurretEntity() != INVALID_ENTITY && Engine.QueryInterface(cmpTurret.GetTurretEntity(), IID_Position);
		const cmpPos = cmpTurretPos || Engine.QueryInterface(ent, IID_Position);
		if (cmpPos && cmpPos.IsInWorld())
			cmpFxPosition.SetYRotation(cmpPos.GetRotation().y);
		const cmpFxOwnership = Engine.QueryInterface(fx, IID_Ownership);
		if (cmpFxOwnership && cmpOwnership)
			cmpFxOwnership.SetOwner(cmpOwnership.GetOwner());
	}
	return info;
}

{
	const performAttack = Attack.prototype.PerformAttack;
	Attack.prototype.PerformAttack = function(type, target)
	{
		const cmpBurstFire = typeof IID_BurstFire != "undefined" && Engine.QueryInterface(this.entity, IID_BurstFire);
		const cmpAmmoSupply = typeof IID_AmmoSupply != "undefined" && Engine.QueryInterface(this.entity, IID_AmmoSupply);
		const cmpTankCrew = typeof IID_TankCrew != "undefined" && Engine.QueryInterface(this.entity, IID_TankCrew);
		const cmpOccWep = typeof IID_OccupiedWeapon != "undefined" && Engine.QueryInterface(this.entity, IID_OccupiedWeapon);
		const fires = type == "Ranged" &&
			(!cmpTankCrew || cmpTankCrew.CanFire()) &&
			(!cmpOccWep || cmpOccWep.GetOccupant() != INVALID_ENTITY) &&
			(!cmpBurstFire || cmpBurstFire.CanFire()) &&
			(!cmpAmmoSupply || cmpAmmoSupply.HasAmmo());
		const result = performAttack.apply(this, arguments);
		if (fires)
		{
			const info = SpawnMuzzleEffects(this.entity);
			if (info && info.soundOnSpawn)
				PlaySound("attack_ranged", this.entity);
		}
		return result;
	};
}
