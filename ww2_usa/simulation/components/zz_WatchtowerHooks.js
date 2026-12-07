/**
 * Delegates BuildingAI, Attack, and Sound on OccupiedWeapon structures (Wooden Watchtower)
 * to the weapon of the garrisoned soldier (e.g., Bazooka, Sniper, MG, Flamethrower, Rifleman).
 * When unoccupied or occupied by a unit without a ranged weapon, firing is disabled.
 */
{
	function getOccupantContext(ent)
	{
		if (typeof IID_OccupiedWeapon == "undefined")
			return null;
		const cmpOccWep = Engine.QueryInterface(ent, IID_OccupiedWeapon);
		if (!cmpOccWep)
			return null;
		const occ = cmpOccWep.GetOccupant();
		if (occ == INVALID_ENTITY)
			return { "occupied": false, "occ": INVALID_ENTITY, "attack": null, "sound": null };
		return {
			"occupied": true,
			"occ": occ,
			"attack": Engine.QueryInterface(occ, IID_Attack),
			"sound": Engine.QueryInterface(occ, IID_Sound)
		};
	}

	const origGetArrowCount = BuildingAI.prototype.GetArrowCount;
	BuildingAI.prototype.GetArrowCount = function()
	{
		const ctx = getOccupantContext(this.entity);
		if (ctx)
			return ctx.occupied && ctx.attack ? 1 : 0;
		return origGetArrowCount.apply(this, arguments);
	};

	const origOnGarrisonChanged = BuildingAI.prototype.OnGarrisonedUnitsChanged;
	BuildingAI.prototype.OnGarrisonedUnitsChanged = function(msg)
	{
		origOnGarrisonChanged.apply(this, arguments);
		const ctx = getOccupantContext(this.entity);
		if (!ctx)
			return;

		// Reset firing timer and rebuild range queries so range/repeat match the new occupant
		if (this.timer)
		{
			Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).CancelTimer(this.timer);
			this.timer = undefined;
		}
		this.currentRound = 0;
		this.arrowsLeft = 0;
		this.targetUnits = [];
		this.focusTargets = [];
		this.SetupRangeQuery();
		this.SetupGaiaRangeQuery();

		const cmpPlayer = QueryOwnerInterface(this.entity, IID_Player);
		if (cmpPlayer)
			Engine.QueryInterface(SYSTEM_ENTITY, IID_GuiInterface)?.SetSelectionDirty(cmpPlayer.GetPlayerID());
	};

	const origGetAttackName = Attack.prototype.GetAttackName;
	Attack.prototype.GetAttackName = function(type)
	{
		const ctx = type == "Ranged" && getOccupantContext(this.entity);
		if (ctx)
			return ctx.occupied && ctx.attack ? ctx.attack.GetAttackName(type) : translate("Unoccupied");
		return origGetAttackName.apply(this, arguments);
	};

	const origGetEffectsData = Attack.prototype.GetAttackEffectsData;
	Attack.prototype.GetAttackEffectsData = function(type, splash)
	{
		const ctx = type == "Ranged" && getOccupantContext(this.entity);
		if (ctx && ctx.occupied && ctx.attack)
			return ctx.attack.GetAttackEffectsData(type, splash);
		return origGetEffectsData.apply(this, arguments);
	};

	const origGetSplashData = Attack.prototype.GetSplashData;
	Attack.prototype.GetSplashData = function(type)
	{
		const ctx = type == "Ranged" && getOccupantContext(this.entity);
		if (ctx)
			return ctx.occupied && ctx.attack ? ctx.attack.GetSplashData(type) : undefined;
		return origGetSplashData.apply(this, arguments);
	};

	const origGetRange = Attack.prototype.GetRange;
	Attack.prototype.GetRange = function(type)
	{
		const ctx = type == "Ranged" && getOccupantContext(this.entity);
		if (ctx)
			return ctx.occupied && ctx.attack ? ctx.attack.GetRange(type) : { "min": 0, "max": 0 };
		return origGetRange.apply(this, arguments);
	};

	const origGetRepeatTime = Attack.prototype.GetRepeatTime;
	Attack.prototype.GetRepeatTime = function(type)
	{
		const ctx = type == "Ranged" && getOccupantContext(this.entity);
		if (ctx && ctx.occupied && ctx.attack)
			return ctx.attack.GetRepeatTime(type);
		return origGetRepeatTime.apply(this, arguments);
	};

	const origGetTimers = Attack.prototype.GetTimers;
	Attack.prototype.GetTimers = function(type)
	{
		const ctx = type == "Ranged" && getOccupantContext(this.entity);
		if (ctx && ctx.occupied && ctx.attack)
			return ctx.attack.GetTimers(type);
		return origGetTimers.apply(this, arguments);
	};

	const origCanAttack = Attack.prototype.CanAttack;
	Attack.prototype.CanAttack = function(target, wantedTypes)
	{
		const ctx = getOccupantContext(this.entity);
		if (ctx)
		{
			if (!ctx.occupied || !ctx.attack)
				return false;
			if (!origCanAttack.apply(this, arguments))
				return false;
			const restricted = ctx.attack.GetRestrictedClasses("Ranged");
			if (restricted && restricted.length)
			{
				const cmpTargetId = QueryMiragedInterface(target, IID_Identity);
				if (cmpTargetId && MatchesClassList(cmpTargetId.GetClassesList(), restricted))
					return false;
			}
			return true;
		}
		return origCanAttack.apply(this, arguments);
	};

	const origPerformAttack = Attack.prototype.PerformAttack;
	Attack.prototype.PerformAttack = function(type, target)
	{
		const ctx = type == "Ranged" && getOccupantContext(this.entity);
		if (!ctx)
			return origPerformAttack.apply(this, arguments);

		if (!ctx.occupied || !ctx.attack || !ctx.attack.template?.Ranged?.Projectile)
			return;

		const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
		if (!cmpPosition || !cmpPosition.IsInWorld())
			return;
		const selfPosition = cmpPosition.GetPosition();

		const cmpTargetPosition = Engine.QueryInterface(target, IID_Position);
		if (!cmpTargetPosition || !cmpTargetPosition.IsInWorld())
			return;
		const targetPosition = cmpTargetPosition.GetPosition();

		const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
		if (!cmpOwnership)
			return;
		const attackerOwner = cmpOwnership.GetOwner();

		const occRanged = ctx.attack.template.Ranged;
		const delay = +(occRanged.EffectDelay || 0);
		const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
		const turnLength = cmpTimer.GetLatestTurnLength() / 1000;
		const horizSpeed = +occRanged.Projectile.Speed;
		const gravity = +occRanged.Projectile.Gravity;
		const targetVelocity = Vector3D.sub(targetPosition, cmpTargetPosition.GetPreviousPosition()).div(turnLength);
		const timeToTarget = PositionHelper.PredictTimeToTarget(selfPosition, horizSpeed, targetPosition, targetVelocity);

		let predictedPosition = targetPosition;
		if (timeToTarget !== false)
		{
			const useUnitMotion = randBool(Math.max(0, 0.75 - timeToTarget / 1.333));
			if (useUnitMotion)
			{
				const cmpTargetUnitMotion = Engine.QueryInterface(target, IID_UnitMotion);
				const cmpTargetUnitAI = Engine.QueryInterface(target, IID_UnitAI);
				if (cmpTargetUnitMotion && (!cmpTargetUnitAI || !cmpTargetUnitAI.IsFormationMember()))
				{
					const pos2D = cmpTargetUnitMotion.EstimateFuturePosition(timeToTarget);
					predictedPosition.x = pos2D.x;
					predictedPosition.z = pos2D.y;
				}
				else
					predictedPosition = Vector3D.mult(targetVelocity, timeToTarget).add(targetPosition);
			}
			else
				predictedPosition = Vector3D.mult(targetVelocity, timeToTarget).add(targetPosition);
		}

		const predictedHeight = cmpTargetPosition.GetHeightAt(predictedPosition.x, predictedPosition.z);
		const distanceModifiedSpread = ApplyValueModificationsToEntity(
			"Attack/Ranged/Projectile/Spread", +occRanged.Projectile.Spread, ctx.occ) *
			predictedPosition.horizDistanceTo(selfPosition) / 100;

		let actorName = occRanged.Projectile.ActorName || "";
		const impactActorName = occRanged.Projectile.ImpactActorName || "";
		const impactAnimationLifetime = occRanged.Projectile.ImpactAnimationLifetime || 0;

		const deltaLaunchPoint = new Vector3D(0, +this.template.Ranged.Projectile.LaunchPoint["@y"], 0);
		let launchPoint = Vector3D.add(selfPosition, deltaLaunchPoint);
		const cmpVisual = Engine.QueryInterface(this.entity, IID_Visual);
		if (cmpVisual)
		{
			if (!actorName)
				actorName = cmpVisual.GetProjectileActor();
			const visualLaunch = cmpVisual.GetProjectileLaunchPoint();
			if (visualLaunch.length() > 0)
				launchPoint = visualLaunch;
		}

		const cmpProjectileManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_ProjectileManager);
		const attackImpactSound = ctx.sound ? ctx.sound.GetSoundGroup("attack_impact_ranged") : "";
		const friendlyFire = occRanged.Projectile.FriendlyFire == "true";
		const count = Math.max(1, Math.floor(
			ApplyValueModificationsToEntity(
				"Attack/Ranged/Projectile/Count",
				occRanged.Projectile.Count ? +occRanged.Projectile.Count : 1,
				ctx.occ
			)
		));

		for (let i = 0; i < count; ++i)
		{
			const randNorm = randomNormal2D();
			const offsetX = randNorm[0] * distanceModifiedSpread;
			const offsetZ = randNorm[1] * distanceModifiedSpread;

			const projectileData = {
				"type": "Ranged",
				"attackData": ctx.attack.GetAttackEffectsData("Ranged"),
				"splash": ctx.attack.GetSplashData("Ranged"),
				"attacker": this.entity,
				"attackerOwner": attackerOwner,
				"target": target,
				"position": new Vector3D(predictedPosition.x + offsetX, predictedHeight, predictedPosition.z + offsetZ),
				"friendlyFire": friendlyFire,
				"attackImpactSound": attackImpactSound
			};

			const realHorizDistance = projectileData.position.horizDistanceTo(selfPosition);
			const projectileTimeToTarget = realHorizDistance / horizSpeed;
			const projectileDelay = delay + projectileTimeToTarget * 1000;

			projectileData.direction = Vector3D.sub(projectileData.position, selfPosition).div(realHorizDistance);
			projectileData.projectileId = cmpProjectileManager.LaunchProjectileAtPoint(
				launchPoint, projectileData.position, horizSpeed, gravity, actorName, impactActorName, impactAnimationLifetime
			);

			if (projectileDelay)
				cmpTimer.SetTimeout(SYSTEM_ENTITY, IID_DelayedDamage, "Hit", projectileDelay, projectileData);
			else
				Engine.QueryInterface(SYSTEM_ENTITY, IID_DelayedDamage).Hit(projectileData, 0);
		}
	};

	const origGetSoundGroup = Sound.prototype.GetSoundGroup;
	Sound.prototype.GetSoundGroup = function(name)
	{
		if (name == "attack_ranged" || name == "attack_impact_ranged")
		{
			const ctx = getOccupantContext(this.entity);
			if (ctx)
				return ctx.occupied && ctx.sound ? ctx.sound.GetSoundGroup(name) : "";
		}
		return origGetSoundGroup.apply(this, arguments);
	};

	const origPlaySoundGroup = Sound.prototype.PlaySoundGroup;
	Sound.prototype.PlaySoundGroup = function(name)
	{
		if (name == "attack_ranged" || name == "attack_impact_ranged")
		{
			const ctx = getOccupantContext(this.entity);
			if (ctx)
			{
				if (!ctx.occupied || !ctx.sound)
					return;
				const soundName = ctx.sound.GetSoundGroup(name);
				if (soundName)
				{
					const cmpSoundManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_SoundManager);
					if (cmpSoundManager)
						cmpSoundManager.PlaySoundGroup(soundName, this.entity);
				}
				return;
			}
		}
		return origPlaySoundGroup.apply(this, arguments);
	};
}
