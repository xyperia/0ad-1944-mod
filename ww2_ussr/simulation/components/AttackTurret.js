/**
 * Overrides Attack.prototype.PerformAttack for entities with VehicleTurret so ranged projectiles launch
 * directly from the rotated turret barrel point (and trigger turret recoil) without mutating the read-only
 * IID_ProjectileManager C++ proxy. Loads after public Attack.js and before BurstFire.js / MuzzleFlash.js.
 */
{
	const origPerformAttack = Attack.prototype.PerformAttack;
	Attack.prototype.PerformAttack = function(type, target)
	{
		const cmpVehicleTurret = typeof IID_VehicleTurret != "undefined" && Engine.QueryInterface(this.entity, IID_VehicleTurret);
		if (!cmpVehicleTurret || !this.template[type] || !this.template[type].Projectile)
			return origPerformAttack.apply(this, arguments);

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

		const data = {
			"type": type,
			"attackData": this.GetAttackEffectsData(type),
			"splash": this.GetSplashData(type),
			"attacker": this.entity,
			"attackerOwner": attackerOwner,
			"target": target,
		};

		let delay = +(this.template[type].EffectDelay || 0);

		const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
		const turnLength = cmpTimer.GetLatestTurnLength() / 1000;
		const horizSpeed = +this.template[type].Projectile.Speed;
		const gravity = +this.template[type].Projectile.Gravity;
		const targetVelocity = Vector3D.sub(targetPosition, cmpTargetPosition.GetPreviousPosition()).div(turnLength);
		let timeToTarget = PositionHelper.PredictTimeToTarget(selfPosition, horizSpeed, targetPosition, targetVelocity);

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
		const distanceModifiedSpread = ApplyValueModificationsToEntity("Attack/" + type + "/Projectile/Spread", +this.template[type].Projectile.Spread, this.entity) *
			predictedPosition.horizDistanceTo(selfPosition) / 100;
		const randNorm = randomNormal2D();
		const offsetX = randNorm[0] * distanceModifiedSpread;
		const offsetZ = randNorm[1] * distanceModifiedSpread;

		data.position = new Vector3D(predictedPosition.x + offsetX, predictedHeight, predictedPosition.z + offsetZ);

		const realHorizDistance = data.position.horizDistanceTo(selfPosition);
		timeToTarget = realHorizDistance / horizSpeed;
		delay += timeToTarget * 1000;
		data.direction = Vector3D.sub(data.position, selfPosition).div(realHorizDistance);

		let actorName = this.template[type].Projectile.ActorName || "";
		const impactActorName = this.template[type].Projectile.ImpactActorName || "";
		const impactAnimationLifetime = this.template[type].Projectile.ImpactAnimationLifetime || 0;

		const deltaLaunchPoint = new Vector3D(0, +this.template[type].Projectile.LaunchPoint["@y"], 0);
		let launchPoint = cmpVehicleTurret.GetLaunchPoint() || Vector3D.add(selfPosition, deltaLaunchPoint);
		if (!actorName)
		{
			const cmpVisual = Engine.QueryInterface(this.entity, IID_Visual);
			if (cmpVisual)
				actorName = cmpVisual.GetProjectileActor();
		}

		const cmpProjectileManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_ProjectileManager);
		data.projectileId = cmpProjectileManager.LaunchProjectileAtPoint(launchPoint, data.position, horizSpeed, gravity, actorName, impactActorName, impactAnimationLifetime);

		const cmpSound = Engine.QueryInterface(this.entity, IID_Sound);
		data.attackImpactSound = cmpSound ? cmpSound.GetSoundGroup("attack_impact_" + type.toLowerCase()) : "";
		data.friendlyFire = this.template[type].Projectile.FriendlyFire == "true";

		if (delay)
			cmpTimer.SetTimeout(SYSTEM_ENTITY, IID_DelayedDamage, "Hit", delay, data);
		else
			Engine.QueryInterface(SYSTEM_ENTITY, IID_DelayedDamage).Hit(data, 0);

		cmpVehicleTurret.PlayFireAnimation(this.GetRepeatTime(type));
	};
}
